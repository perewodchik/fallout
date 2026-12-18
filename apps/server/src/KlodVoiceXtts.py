# Живой актёрский синтез речи на GPU (CUDA) через Coqui XTTS-v2 для Клода и всех NPC игры.
# Кэширует эмбеддинги референсных голосов (gpt_cond_latent + speaker_embedding) в VRAM при старте,
# накладывает контекстные Fallout-эффекты (klod, robot, radio, tape, tape_damaged, armor, ghoul, clean)
# и возвращает время синтеза каждой фразы (ms).
import base64
import contextlib
import io
import json
import os
import re
import sys
import time
import warnings
import wave

os.environ.setdefault("COQUI_TOS_AGREED", "1")
warnings.filterwarnings("ignore")

import numpy as np
from scipy.signal import lfilter
import soundfile as sf
import torch
import torchaudio

# torchaudio >=2.9 требует shared FFmpeg DLL для torchcodec; читаем WAV напрямую через soundfile
def _sf_load(filepath, *args, **kwargs):
    data, sr = sf.read(str(filepath), dtype="float32", always_2d=True)
    return torch.from_numpy(data.T.copy()), sr

torchaudio.load = _sf_load

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

REFS_DIR = sys.argv[1]
SAMPLE_RATE = 24000
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
if DEVICE == "cuda":
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    torch.set_float32_matmul_precision("high")

from TTS.api import TTS

t_load = time.perf_counter()
with contextlib.redirect_stdout(sys.stderr):
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(DEVICE)
xtts = tts.synthesizer.tts_model
xtts.eval()

# Кэш эмбеддингов референсных голосов в VRAM (экономит ~300-500 мс на каждой фразе)
LATENTS: dict[str, tuple[torch.Tensor, torch.Tensor]] = {}
if os.path.isdir(REFS_DIR):
    for fname in sorted(os.listdir(REFS_DIR)):
        if not fname.lower().endswith(".wav"):
            continue
        key = os.path.splitext(fname)[0]
        path = os.path.join(REFS_DIR, fname)
        try:
            with torch.inference_mode():
                gpt_cond_latent, speaker_embedding = xtts.get_conditioning_latents(
                    audio_path=[path],
                    gpt_cond_len=6,
                    max_ref_length=10,
                    sound_norm_refs=True,
                )
            LATENTS[key] = (gpt_cond_latent, speaker_embedding)
        except Exception as e:
            sys.stderr.write(f"[xtts] failed ref {fname}: {e}\n")

DEFAULT_REF = "m_lively" if "m_lively" in LATENTS else (next(iter(LATENTS), None))

# Прогрев GPU на короткой фразе
if DEFAULT_REF:
    with torch.inference_mode():
        g_lat, s_emb = LATENTS[DEFAULT_REF]
        _ = xtts.inference(
            text="Проверка связи.",
            language="ru",
            gpt_cond_latent=g_lat,
            speaker_embedding=s_emb,
            temperature=0.72,
            speed=1.04,
            enable_text_splitting=False,
        )

load_ms = round((time.perf_counter() - t_load) * 1000)


def highpass(x: np.ndarray, sr: int, hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * np.pi * hz)
    a = rc / (rc + 1.0 / sr)
    return lfilter([a, -a], [1.0, -a], x).astype(np.float32)


def lowpass(x: np.ndarray, sr: int, hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * np.pi * hz)
    a = (1.0 / sr) / (rc + 1.0 / sr)
    return lfilter([a], [1.0, -(1.0 - a)], x).astype(np.float32)


def comb(x: np.ndarray, sr: int, delay_ms: float, feedback: float, wet: float) -> np.ndarray:
    d = max(1, round((delay_ms / 1000.0) * sr))
    a = np.zeros(d + 1, dtype=np.float32)
    a[0] = 1.0
    a[d] = -feedback
    y = lfilter([1.0], a, x).astype(np.float32)
    return x * (1.0 - wet) + y * wet


def ring_mod(x: np.ndarray, sr: int, freq_hz: float, wet: float) -> np.ndarray:
    idx = np.arange(len(x), dtype=np.float32)
    return (x * ((1.0 - wet) + wet * np.sin((2.0 * np.pi * freq_hz / sr) * idx))).astype(np.float32)


def normalize(x: np.ndarray, drive: float = 1.0, peak_target: float = 0.92) -> np.ndarray:
    s = np.tanh(x * drive).astype(np.float32) if drive > 1.01 else x
    peak = float(np.max(np.abs(s))) if len(s) else 0.0
    if peak > 1e-6:
        s = s * (peak_target / peak)
    return s


def compress_voice(x: np.ndarray, sr: int, ratio: float = 2.8, threshold: float = 0.20) -> np.ndarray:
    if len(x) < 32:
        return x
    env = lowpass(np.abs(x).astype(np.float32), sr, 12.0)
    gain = np.ones_like(env, dtype=np.float32)
    over = env > threshold
    if np.any(over):
        compressed = threshold + (env[over] - threshold) / ratio
        gain[over] = compressed / np.maximum(env[over], 1e-6)
    return (x * gain).astype(np.float32)


def presence_eq(x: np.ndarray, sr: int, warmth: float = 0.12, presence: float = 0.22) -> np.ndarray:
    body = lowpass(highpass(x, sr, 120.0), sr, 420.0)
    air = lowpass(highpass(x, sr, 1800.0), sr, 4800.0)
    return (x + body * warmth + air * presence).astype(np.float32)


def apply_fx(samples: np.ndarray, sr: int, fx: str, style: str) -> np.ndarray:
    s = highpass(samples.astype(np.float32, copy=False), sr, 80.0)
    s = compress_voice(s, sr, ratio=2.8 if fx == "clean" else 2.5, threshold=0.19)

    if fx == "klod":
        s = comb(s, sr, 4.6, 0.56, 0.44)
        s = ring_mod(s, sr, 42.0, 0.20)
        s = lowpass(highpass(s, sr, 300.0), sr, 3800.0)
        return normalize(s, drive=1.9, peak_target=0.92)

    if fx == "robot":
        s = comb(s, sr, 5.8, 0.66, 0.56)
        s = ring_mod(s, sr, 64.0, 0.32)
        s = lowpass(highpass(s, sr, 350.0), sr, 3500.0)
        return normalize(s, drive=2.1, peak_target=0.92)

    if fx == "armor":
        s = comb(s, sr, 3.1, 0.44, 0.38)
        s = lowpass(highpass(s, sr, 240.0), sr, 2900.0)
        return normalize(s, drive=2.0, peak_target=0.92)

    if fx == "radio":
        s = lowpass(highpass(s, sr, 300.0), sr, 3600.0)
        rng = np.random.default_rng(len(s))
        hiss = lowpass(highpass(rng.standard_normal(len(s)).astype(np.float32), sr, 700.0), sr, 3200.0)
        s = s + hiss * 0.008
        return normalize(s, drive=1.55, peak_target=0.93)

    if fx in ("tape", "tape_damaged"):
        n = len(s)
        t = np.arange(n, dtype=np.float32) / sr
        wobble = (0.0020 if fx == "tape_damaged" else 0.0009) * np.sin(2.0 * np.pi * 0.65 * t)
        pos = np.clip(np.arange(n, dtype=np.float32) + wobble * sr, 0, max(0, n - 1))
        s = np.interp(pos, np.arange(n, dtype=np.float32), s).astype(np.float32)
        s = lowpass(highpass(s, sr, 280.0), sr, 3400.0)
        rng = np.random.default_rng(n)
        hiss = lowpass(highpass(rng.standard_normal(n).astype(np.float32), sr, 600.0), sr, 3800.0)
        s = s + hiss * (0.022 if fx == "tape_damaged" else 0.012)
        if fx == "tape_damaged" and n > sr:
            for frac in (0.33, 0.68):
                c = int(n * frac)
                w = int(sr * 0.14)
                s[max(0, c - w):min(n, c + w)] *= 0.22
            clicks = rng.random(n) < 0.00045
            s[clicks] += rng.uniform(-0.35, 0.35, int(np.sum(clicks))).astype(np.float32)
        return normalize(s, drive=1.7, peak_target=0.92)

    if fx == "ghoul":
        s = ring_mod(s, sr, 34.0, 0.16)
        s = presence_eq(s, sr, warmth=0.16, presence=0.25)
        s = lowpass(highpass(s, sr, 170.0), sr, 4100.0)
        return normalize(s, drive=2.2, peak_target=0.93)

    warmth = 0.16 if style in ("gritty", "dramatic", "warm") else 0.10
    presence = 0.26 if style in ("lively", "snarky", "gritty") else 0.20
    drive = 1.38 if style == "gritty" else 1.24 if style in ("lively", "snarky") else 1.18
    s = presence_eq(s, sr, warmth=warmth, presence=presence)
    return normalize(s, drive=drive, peak_target=0.93)


def split_sentences(text: str, max_len: int = 150) -> list[str]:
    """Простое разбиение длинного текста на предложения без зависимости от spacy."""
    if len(text) <= max_len:
        return [text]
    raw = [p.strip() for p in re.split(r"(?<=[.!?…])\s+", text) if p.strip()]
    out: list[str] = []
    cur = ""
    for part in raw:
        if cur and len(cur) + 1 + len(part) > max_len:
            out.append(cur)
            cur = part
        else:
            cur = f"{cur} {part}".strip() if cur else part
    if cur:
        out.append(cur)
    return out or [text]


def encode_pcm16(samples: np.ndarray) -> bytes:
    pcm = np.clip(samples, -1.0, 1.0)
    return np.round(pcm * 32767.0).astype("<i2").tobytes()


def apply_fx_stream_chunk(samples: np.ndarray, sr: int, fx: str, style: str) -> np.ndarray:
    """Быстрая обработка потокового чанка без резких скачков громкости между кусками."""
    s = highpass(samples.astype(np.float32, copy=False), sr, 80.0)
    if fx == "klod":
        s = comb(s, sr, 4.6, 0.54, 0.42)
        s = ring_mod(s, sr, 42.0, 0.18)
        s = lowpass(highpass(s, sr, 300.0), sr, 3800.0)
        s = np.tanh(s * 1.75).astype(np.float32) * 0.90
    elif fx == "robot":
        s = comb(s, sr, 5.8, 0.64, 0.52)
        s = ring_mod(s, sr, 64.0, 0.30)
        s = lowpass(highpass(s, sr, 350.0), sr, 3500.0)
        s = np.tanh(s * 1.9).astype(np.float32) * 0.90
    elif fx == "armor":
        s = comb(s, sr, 3.1, 0.42, 0.36)
        s = lowpass(highpass(s, sr, 240.0), sr, 2900.0)
        s = np.tanh(s * 1.8).astype(np.float32) * 0.90
    elif fx == "radio":
        s = lowpass(highpass(s, sr, 300.0), sr, 3600.0)
        rng = np.random.default_rng(len(s))
        hiss = lowpass(highpass(rng.standard_normal(len(s)).astype(np.float32), sr, 700.0), sr, 3200.0)
        s = np.tanh((s + hiss * 0.008) * 1.5).astype(np.float32) * 0.92
    elif fx in ("tape", "tape_damaged"):
        s = lowpass(highpass(s, sr, 280.0), sr, 3400.0)
        rng = np.random.default_rng(len(s))
        hiss = lowpass(highpass(rng.standard_normal(len(s)).astype(np.float32), sr, 600.0), sr, 3800.0)
        s = np.tanh((s + hiss * (0.020 if fx == "tape_damaged" else 0.011)) * 1.6).astype(np.float32) * 0.90
    elif fx == "ghoul":
        s = ring_mod(s, sr, 34.0, 0.16)
        s = presence_eq(s, sr, warmth=0.14, presence=0.22)
        s = lowpass(highpass(s, sr, 170.0), sr, 4100.0)
        s = np.tanh(s * 1.95).astype(np.float32) * 0.92
    else:
        warmth = 0.14 if style in ("gritty", "dramatic", "warm") else 0.08
        presence = 0.24 if style in ("lively", "snarky", "gritty") else 0.18
        drive = 1.40 if style == "gritty" else 1.28 if style in ("lively", "snarky") else 1.22
        s = presence_eq(s, sr, warmth=warmth, presence=presence)
        s = np.tanh(s * drive).astype(np.float32) * 0.92
    return s


def encode_wav(samples: np.ndarray, sr: int) -> bytes:
    pcm = np.clip(samples, -1.0, 1.0)
    pcm16 = np.round(pcm * 32767.0).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


def sanitize_text(text: str) -> str:
    t = re.sub(r"\[[^\]]{1,40}\]", "...", text)
    t = t.replace("«", '"').replace("»", '"').replace("№", " номер ")
    t = re.sub(r"\s+", " ", t).strip()
    return t


def pick_ref(speaker: str, style: str, rate: float, fx: str) -> str:
    female = speaker in ("xenia", "baya", "kseniya")
    if female:
        if rate <= 0.96 or style == "warm":
            cand = "f_warm"
        elif style in ("gritty", "dramatic"):
            cand = "f_strong"
        else:
            cand = "f_lively"
    else:
        if fx == "klod" or style == "snarky":
            cand = "m_snarky"
        elif rate >= 1.08:
            cand = "m_young"
        elif rate <= 0.95:
            cand = "m_elder"
        elif style == "gritty" or fx in ("armor", "ghoul"):
            cand = "m_gritty"
        elif style == "dramatic":
            cand = "m_dramatic"
        else:
            cand = "m_lively"
    return cand if cand in LATENTS else (DEFAULT_REF or "")


print(json.dumps({"ready": True, "engine": "xtts_v2", "device": DEVICE, "refs": len(LATENTS), "loadMs": load_ms}), flush=True)

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req_id = None
    try:
        req = json.loads(line)
        req_id = req.get("id")
        text = sanitize_text(str(req.get("text", "")))
        if not text or not DEFAULT_REF:
            print(json.dumps({"id": req_id, "b64": None}), flush=True)
            continue
        spk = str(req.get("speaker") or "eugene")
        fx = str(req.get("fx") or "clean")
        rate = float(req.get("rate") or 1.0)
        style = str(req.get("style") or "lively")
        ref_key = str(req.get("ref") or "") or pick_ref(spk, style, rate, fx)
        if ref_key not in LATENTS:
            ref_key = DEFAULT_REF
        g_lat, s_emb = LATENTS[ref_key]

        # Скорость и температура по характеру персонажа
        speed = max(0.92, min(1.16, 1.0 + (rate - 1.0) * 0.75 + (0.04 if style in ("lively", "snarky") else 0.0)))
        temp = 0.78 if style in ("lively", "snarky") else 0.74 if style == "dramatic" else 0.68 if style == "gritty" else 0.72
        want_stream = bool(req.get("stream"))

        t0 = time.perf_counter()
        parts = split_sentences(text, max_len=150)
        if want_stream:
            ttfb_ms = None
            with torch.inference_mode():
                for part in parts:
                    for ch in xtts.inference_stream(
                        text=part,
                        language="ru",
                        gpt_cond_latent=g_lat,
                        speaker_embedding=s_emb,
                        temperature=temp,
                        length_penalty=1.0,
                        repetition_penalty=5.0,
                        top_k=50,
                        top_p=0.85,
                        speed=speed,
                        stream_chunk_size=24,
                        enable_text_splitting=False,
                    ):
                        arr = ch.detach().cpu().numpy().astype(np.float32, copy=False)
                        if len(arr) == 0:
                            continue
                        out_ch = apply_fx_stream_chunk(arr, SAMPLE_RATE, fx, style)
                        pcm_bytes = encode_pcm16(out_ch)
                        if ttfb_ms is None:
                            ttfb_ms = round((time.perf_counter() - t0) * 1000, 1)
                        print(json.dumps({"id": req_id, "chunk": base64.b64encode(pcm_bytes).decode("ascii")}), flush=True)
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
            print(json.dumps({"id": req_id, "done": True, "ttfb": ttfb_ms or elapsed_ms, "ms": elapsed_ms, "ref": ref_key}), flush=True)
        else:
            wav_parts = []
            with torch.inference_mode():
                for part in parts:
                    res = xtts.inference(
                        text=part,
                        language="ru",
                        gpt_cond_latent=g_lat,
                        speaker_embedding=s_emb,
                        temperature=temp,
                        length_penalty=1.0,
                        repetition_penalty=5.0,
                        top_k=50,
                        top_p=0.85,
                        speed=speed,
                        enable_text_splitting=False,
                    )
                    wav_parts.append(np.asarray(res["wav"], dtype=np.float32))
            wav_arr = np.concatenate(wav_parts) if len(wav_parts) > 1 else wav_parts[0]
            out = apply_fx(wav_arr, SAMPLE_RATE, fx, style)
            wav = encode_wav(out, SAMPLE_RATE)
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
            print(json.dumps({"id": req_id, "b64": base64.b64encode(wav).decode("ascii"), "ms": elapsed_ms, "ref": ref_key}), flush=True)
    except Exception as e:
        print(json.dumps({"id": req_id, "b64": None, "error": str(e)}), flush=True)
