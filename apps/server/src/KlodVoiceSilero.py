# Единый воркер живого синтеза речи для всех персонажей игры на Silero TTS v5_ru.
# Поддерживает 5 спикеров (eugene, aidar, xenia, baya, kseniya), возрастной/индивидуальный сдвиг тембра (rate, tone)
# и акустические контексты: clean, klod (Fallout-синт), robot, radio, tape, tape_damaged, armor, ghoul.
import base64
import io
import json
import os
import re
import sys
import warnings
import wave

warnings.filterwarnings("ignore")

import numpy as np
from scipy.signal import lfilter
import torch

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

MODEL_PATH = sys.argv[1]
DEFAULT_SPEAKER = os.environ.get("KLOD_SPEAKER", "eugene")
SAMPLE_RATE = 24000

torch.set_num_threads(int(os.environ.get("KLOD_TTS_THREADS", "4")))
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
model = torch.package.PackageImporter(MODEL_PATH).load_pickle("tts_models", "model")
model.to(DEVICE)

# Прогрев при старте
model.apply_tts(
    text="Проверка.",
    speaker=DEFAULT_SPEAKER,
    sample_rate=SAMPLE_RATE,
    put_accent=True,
    put_yo=True,
    put_stress_homo=True,
    put_yo_homo=True,
)


def apply_rate(x: np.ndarray, rate: float) -> np.ndarray:
    """Чистый ресемплинг без фазовых артефактов (<1 мс): сдвигает высоту и темп вместе."""
    if abs(rate - 1.0) < 0.005 or len(x) < 16:
        return x
    new_len = max(16, int(round(len(x) / rate)))
    xp = np.linspace(0.0, 1.0, len(x), dtype=np.float32)
    fp = np.linspace(0.0, 1.0, new_len, dtype=np.float32)
    return np.interp(fp, xp, x).astype(np.float32)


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


def normalize(x: np.ndarray, drive: float = 1.0, peak_target: float = 0.90) -> np.ndarray:
    s = np.tanh(x * drive).astype(np.float32) if drive > 1.01 else x
    peak = float(np.max(np.abs(s))) if len(s) else 0.0
    if peak > 1e-6:
        s = s * (peak_target / peak)
    return s


def compress_voice(x: np.ndarray, sr: int, ratio: float = 3.0, threshold: float = 0.20) -> np.ndarray:
    """Мягкий голосовой компрессор: вытягивает тихие слоги и концовки фраз, делает речь плотной и близкой."""
    if len(x) < 32:
        return x
    # Сглаженная огибающая (~18 мс)
    env = lowpass(np.abs(x).astype(np.float32), sr, 12.0)
    gain = np.ones_like(env, dtype=np.float32)
    over = env > threshold
    if np.any(over):
        compressed = threshold + (env[over] - threshold) / ratio
        gain[over] = compressed / np.maximum(env[over], 1e-6)
    return (x * gain).astype(np.float32)


def presence_eq(x: np.ndarray, sr: int, warmth: float = 0.14, presence: float = 0.26) -> np.ndarray:
    """Ретро-радиоспектаклевый EQ: тёплое тело + разборчивое присутствие (2–4 кГц), чтобы голос звучал сочно и близко."""
    body = lowpass(highpass(x, sr, 120.0), sr, 420.0)
    air = lowpass(highpass(x, sr, 1800.0), sr, 4600.0)
    return (x + body * warmth + air * presence).astype(np.float32)


def apply_tone(x: np.ndarray, sr: int, tone: str) -> np.ndarray:
    if tone == "warm":
        return x * 0.78 + lowpass(x, sr, 2100.0) * 0.22
    if tone == "bright":
        return x * 0.80 + highpass(x, sr, 1300.0) * 0.28
    return x


def apply_fx(samples: np.ndarray, sr: int, fx: str, rate: float, tone: str, style: str = "lively") -> np.ndarray:
    s = apply_rate(samples.astype(np.float32, copy=False), rate)
    s = highpass(s, sr, 85.0)
    s = compress_voice(s, sr, ratio=3.2 if fx == "clean" else 2.6, threshold=0.18)
    s = apply_tone(s, sr, tone)

    if fx == "klod":
        # Fallout-синт (metal_3_fallout)
        s = comb(s, sr, 4.6, 0.58, 0.48)
        s = ring_mod(s, sr, 42.0, 0.22)
        s = lowpass(highpass(s, sr, 320.0), sr, 3600.0)
        return normalize(s, drive=2.0, peak_target=0.92)

    if fx == "robot":
        # Более «железный» робот (РУ-3 Пылесос, Алтын, Гид-7, автоматы)
        s = comb(s, sr, 5.8, 0.68, 0.58)
        s = ring_mod(s, sr, 64.0, 0.34)
        s = lowpass(highpass(s, sr, 360.0), sr, 3400.0)
        return normalize(s, drive=2.2, peak_target=0.92)

    if fx == "armor":
        # Голос из шлема силовой брони: короткий резонанс шлема + плотный узкий динамик
        s = comb(s, sr, 3.1, 0.46, 0.40)
        s = lowpass(highpass(s, sr, 250.0), sr, 2800.0)
        return normalize(s, drive=2.1, peak_target=0.92)

    if fx == "radio":
        # Радио / громкоговоритель / терминал — разборчивая полоса без глушения речи
        s = lowpass(highpass(s, sr, 300.0), sr, 3600.0)
        rng = np.random.default_rng(len(s))
        hiss = lowpass(highpass(rng.standard_normal(len(s)).astype(np.float32), sr, 700.0), sr, 3200.0)
        s = s + hiss * 0.008
        return normalize(s, drive=1.6, peak_target=0.93)

    if fx in ("tape", "tape_damaged"):
        # Старая магнитная плёнка 2063–2077: тёплая полоса + детонация ленты + шипение
        n = len(s)
        t = np.arange(n, dtype=np.float32) / sr
        wobble = (0.0022 if fx == "tape_damaged" else 0.0010) * np.sin(2.0 * np.pi * 0.65 * t)
        pos = np.clip(np.arange(n, dtype=np.float32) + wobble * sr, 0, max(0, n - 1))
        s = np.interp(pos, np.arange(n, dtype=np.float32), s).astype(np.float32)
        s = lowpass(highpass(s, sr, 280.0), sr, 3400.0)
        rng = np.random.default_rng(n)
        hiss = lowpass(highpass(rng.standard_normal(n).astype(np.float32), sr, 600.0), sr, 3800.0)
        s = s + hiss * (0.024 if fx == "tape_damaged" else 0.013)
        if fx == "tape_damaged" and n > sr:
            # 2 коротких провала ленты + редкие щелчки треска
            for frac in (0.33, 0.68):
                c = int(n * frac)
                w = int(sr * 0.14)
                s[max(0, c - w):min(n, c + w)] *= 0.22
            clicks = rng.random(n) < 0.00045
            s[clicks] += rng.uniform(-0.35, 0.35, int(np.sum(clicks))).astype(np.float32)
        return normalize(s, drive=1.75, peak_target=0.92)

    if fx == "ghoul":
        # Хрипловатый голос гуля: зернистый перегруз + плотная середина
        s = ring_mod(s, sr, 34.0, 0.18)
        s = presence_eq(s, sr, warmth=0.18, presence=0.28)
        s = lowpass(highpass(s, sr, 170.0), sr, 4000.0)
        return normalize(s, drive=2.35, peak_target=0.93)

    # clean — сочный актёрский голос NPC в стиле ретрофутуризма / Fallout
    warmth = 0.22 if style in ("gritty", "dramatic", "warm") else 0.12
    presence = 0.34 if style in ("lively", "snarky", "gritty") else 0.26
    drive = 1.55 if style == "gritty" else 1.38 if style in ("lively", "snarky") else 1.28
    s = presence_eq(s, sr, warmth=warmth, presence=presence)
    return normalize(s, drive=drive, peak_target=0.93)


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


LATIN_MAP = {
    "a": "а", "b": "б", "c": "ц", "d": "д", "e": "е", "f": "ф", "g": "г",
    "h": "х", "i": "и", "j": "дж", "k": "к", "l": "л", "m": "м", "n": "н",
    "o": "о", "p": "п", "q": "к", "r": "р", "s": "с", "t": "т", "u": "у",
    "v": "в", "w": "в", "x": "кс", "y": "й", "z": "з",
}


def sanitize_text(text: str) -> str:
    # Служебные пометки плёнки вроде [треск], [провал ленты], [шипение] заменяем на паузу, чтобы их не читали вслух
    t = re.sub(r"\[[^\]]{1,40}\]", "...", text)
    t = t.replace("«", '"').replace("»", '"').replace("…", "...").replace("—", " - ").replace("№", " номер ")
    def repl_latin(m: re.Match) -> str:
        return "".join(LATIN_MAP.get(ch.lower(), "") for ch in m.group(0))
    t = re.sub(r"[A-Za-z]+", repl_latin, t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


STRESS_DICT = {
    "пустошь": "п+устошь", "пустоши": "п+устоши", "пустошью": "п+устошью",
    "живица": "жив+ица", "живицу": "жив+ицу", "живицы": "жив+ицы",
    "медногорск": "медного+рск", "медногорска": "медного+рска", "медногорске": "медного+рске",
    "ковыль": "ков+ыль", "ковыля": "ковыл+я", "ковылю": "ковыл+ю",
    "гуменюк": "гумен+юк", "гуменюка": "гуменюк+а", "гуменюку": "гуменюк+у",
    "полынь": "пол+ынь", "полыни": "пол+ыни",
    "опекун": "опек+ун", "опекуна": "опекун+а",
    "крышки": "кр+ышки", "крышек": "кр+ышек", "крышками": "кр+ышками",
    "браслет": "брасл+ет", "браслета": "брасл+ета", "браслете": "брасл+ете",
    "жгут": "жг+ут", "жгута": "жгут+а",
    "алтын": "алт+ын", "алтына": "алт+ына",
    "агафья": "аг+афья", "агафьи": "аг+афьи", "агафье": "аг+афье",
    "архип": "арх+ип", "архипа": "арх+ипа",
    "митрич": "м+итрич", "митрича": "м+итрича",
    "улыбин": "ул+ыбин", "улыбина": "ул+ыбина",
    "бравина": "бр+авина", "бравиной": "бр+авиной",
    "тигель": "т+игель", "тигеля": "т+игеля",
    "сыч": "с+ыч", "сыча": "сыч+а",
}


def apply_stress_dict(text: str) -> str:
    def repl(m: re.Match) -> str:
        w = m.group(0)
        low = w.lower()
        rep = STRESS_DICT.get(low)
        if not rep:
            return w
        if w[0].isupper():
            return rep[0].upper() + rep[1:]
        return rep
    return re.sub(r"[А-Яа-яЁё]+", repl, text)


def xml_escape(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def build_ssml(text: str, style: str, fx: str) -> str:
    """Мягкая SSML-разметка без резких скачков pitch: естественные паузы и ударения."""
    stressed = apply_stress_dict(text)
    body = xml_escape(stressed)
    body = body.replace(" - ", '<break time="150ms"/> ')
    body = body.replace("...", '<break time="220ms"/>')
    # Только мягкая коррекция темпа без ломающего интонацию pitch="high"/"low"
    rate = "medium" if style in ("dramatic", "warm", "gritty") else "fast"
    if fx in ("tape", "tape_damaged"):
        rate = "medium"
    return f'<speak><prosody rate="{rate}">{body}</prosody></speak>'


print(json.dumps({"ready": True, "speaker": DEFAULT_SPEAKER, "device": DEVICE.type}), flush=True)

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req_id = None
    try:
        req = json.loads(line)
        req_id = req.get("id")
        text = sanitize_text(str(req.get("text", "")))
        if not text:
            print(json.dumps({"id": req_id, "b64": None}), flush=True)
            continue
        spk = str(req.get("speaker") or DEFAULT_SPEAKER)
        fx = str(req.get("fx") or "clean")
        rate = float(req.get("rate") or 1.0)
        tone = str(req.get("tone") or "neutral")
        style = str(req.get("style") or "lively")
        ssml = build_ssml(text, style, fx)
        try:
            audio = model.apply_tts(
                ssml_text=ssml,
                speaker=spk,
                sample_rate=SAMPLE_RATE,
                put_accent=True,
                put_yo=True,
                put_stress_homo=True,
                put_yo_homo=True,
            )
        except Exception:
            audio = model.apply_tts(
                text=text,
                speaker=spk,
                sample_rate=SAMPLE_RATE,
                put_accent=True,
                put_yo=True,
                put_stress_homo=True,
                put_yo_homo=True,
            )
        out = apply_fx(audio.detach().cpu().numpy(), SAMPLE_RATE, fx, rate, tone, style)
        wav = encode_wav(out, SAMPLE_RATE)
        print(json.dumps({"id": req_id, "b64": base64.b64encode(wav).decode("ascii")}), flush=True)
    except Exception as e:
        print(json.dumps({"id": req_id, "b64": None, "error": str(e)}), flush=True)
