#!/usr/bin/env python3
"""
Генератор озвучки из озвучка/реплики.json (создаётся командой `npm run voice`)
через локальную модель Silero TTS v5 (v5_ru.pt) + пост-обработка через ffmpeg → озвучка/<код>.ogg.

Запуск:
  python3 apps/server/tools/generate-voice.py --model /path/to/v5_ru.pt [--cache /path/to/key_ogg_cache] [--force]
"""
import argparse
import array
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import types
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import torch
try:
    from num2words import num2words
except ImportError:
    from num_ru import num2words

# Лёгкая замена scipy.signal.firwin (нужна внутри v5_ru.pt для PQMF на 24/8 кГц)
try:
    import scipy.signal  # noqa: F401
except ImportError:
    scipy_mod = types.ModuleType("scipy")
    signal_mod = types.ModuleType("scipy.signal")

    def _firwin(numtaps, cutoff, window=("kaiser", 5.0)):
        alpha = 0.5 * (numtaps - 1)
        m = np.arange(0, numtaps, dtype=np.float64) - alpha
        beta = window[1] if isinstance(window, tuple) else 5.0
        h = cutoff * np.sinc(cutoff * m) * np.kaiser(numtaps, beta)
        return h / np.sum(h)

    signal_mod.firwin = _firwin
    scipy_mod.signal = signal_mod
    sys.modules["scipy"] = scipy_mod
    sys.modules["scipy.signal"] = signal_mod

ROOT = Path(__file__).resolve().parents[3]
VOICE_DIR = ROOT / "озвучка"
LINES_JSON = VOICE_DIR / "реплики.json"
SAMPLE_RATE = 48000

POST_FX_FILTERS = {
    "none": "loudnorm=I=-16:TP=-1.5:LRA=11",
    "radio": "highpass=f=280,lowpass=f=3400,acrusher=bits=11:mode=log:aa=1,acompressor=threshold=-18dB:ratio=4,loudnorm=I=-16:TP=-1.5:LRA=11",
    "loudspeaker": "highpass=f=360,lowpass=f=3000,aecho=0.8:0.75:60|130:0.28|0.15,acompressor=threshold=-20dB:ratio=5,loudnorm=I=-16:TP=-1.5:LRA=11",
    "tape_2077": "highpass=f=220,lowpass=f=3800,vibrato=f=3.0:d=0.07,acompressor=threshold=-18dB:ratio=3,loudnorm=I=-16:TP=-1.5:LRA=11",
    "robot_metallic": "highpass=f=250,lowpass=f=3600,flanger=delay=4:depth=2:speed=2.4,acompressor=threshold=-18dB:ratio=5,loudnorm=I=-16:TP=-1.5:LRA=11",
    "robot_warm": "highpass=f=200,lowpass=f=4600,flanger=delay=2.4:depth=1.0:speed=1.4,loudnorm=I=-16:TP=-1.5:LRA=11",
    "helmet": "highpass=f=340,lowpass=f=2700,aecho=0.8:0.8:18:0.32,acompressor=threshold=-18dB:ratio=5,loudnorm=I=-16:TP=-1.5:LRA=11",
    "ghoul_rasp": "highpass=f=150,equalizer=f=1900:width_type=o:width=1.4:g=3.5,acrusher=bits=11:mode=log:aa=1,loudnorm=I=-16:TP=-1.5:LRA=11",
    "intercom": "highpass=f=420,lowpass=f=3100,acompressor=threshold=-20dB:ratio=5,loudnorm=I=-16:TP=-1.5:LRA=11",
}

# Профиль: (silero_speaker, pitch_semitones, speed, post_fx)
# Специальные профили персонажей (новые из Арсенала-9, Поста № 3, У-156, У-189, Завтра и т.д.)
WHO_PROFILES: dict[str, tuple[str, float, float, str]] = {
    # Форт «Арсенал-9» — Орден Стального Купола (силовая броня / военные)
    "Командор Ворон": ("eugene", -2.5, 0.93, "none"),
    "Оружейник Тигель": ("eugene", -1.5, 0.97, "none"),
    "Паладин Рубеж": ("eugene", -2.0, 0.95, "helmet"),
    # Пост № 3 / Союз Южных Общин (новые NPC)
    "Сержант Груша": ("eugene", -1.5, 1.03, "none"),
    "Повар казармы Фёдор": ("eugene", -1.0, 0.96, "none"),
    "Кассирша Нюра": ("kseniya", -0.5, 1.02, "none"),
    "Старейшина лагеря Игнат": ("eugene", -3.0, 0.88, "none"),
    "Торговка Рита": ("baya", 0.0, 1.05, "none"),
    "Вербовщик Союза": ("aidar", -0.5, 1.05, "none"),
    # Убежище 67
    "Офицер Хват": ("eugene", -1.5, 1.04, "none"),
    "Доктор Мирский": ("eugene", -2.0, 0.92, "none"),
    "Лиза Глухова": ("xenia", 1.0, 1.04, "none"),
    "Лиза": ("xenia", 1.0, 1.04, "none"),
    "Смотритель": ("aidar", -2.0, 0.98, "loudspeaker"),
    "Смотритель (громкоговоритель)": ("aidar", -2.0, 0.98, "loudspeaker"),
    "Громкоговоритель": ("aidar", -2.0, 0.98, "loudspeaker"),
    "Вера": ("kseniya", -0.5, 1.02, "tape_2077"),
    "Вера (кассета)": ("kseniya", -0.5, 1.02, "tape_2077"),
    "Пылесос": ("aidar", 1.5, 1.06, "robot_metallic"),
    "Газонокос": ("aidar", 1.5, 1.06, "robot_metallic"),
    "Опекун": ("baya", 0.5, 1.0, "intercom"),
    "Пульс-3": ("baya", 0.5, 1.0, "intercom"),
    # Холмы / Брод / Долина
    "Марфа": ("kseniya", -2.0, 0.95, "none"),
    "Кузьмич": ("eugene", -2.5, 0.94, "none"),
    "Дед Архип": ("eugene", -3.5, 0.86, "none"),
    "Лёнька": ("xenia", 2.5, 1.10, "none"),
    "DJ Кривой Лёня": ("aidar", 0.0, 1.05, "radio"),
    "Радио": ("aidar", 0.0, 1.05, "radio"),
    "Мэр Ковыль": ("eugene", -1.0, 0.96, "none"),
    "Шериф Колт": ("kseniya", -1.5, 1.0, "none"),
    "Бармен Сёма": ("aidar", -1.0, 0.98, "none"),
    "Валет": ("aidar", 1.0, 1.08, "none"),
    "Стражник Брода": ("eugene", -0.5, 1.02, "none"),
    "Стражница Брода": ("baya", -0.5, 1.03, "none"),
    "Староста Агафья": ("kseniya", -2.5, 0.91, "none"),
    "Дед Митрич": ("eugene", -3.0, 0.88, "none"),
    "Сенька": ("aidar", 1.5, 1.06, "none"),
    "Голова Гайка": ("kseniya", -2.0, 1.04, "none"),
    "Тётя Гайка": ("kseniya", -2.0, 1.04, "none"),
    "Мальчишка Ося": ("xenia", 3.0, 1.12, "none"),
    "Пасечник Ефим": ("eugene", -2.0, 0.90, "none"),
    "Отшельник Пахом": ("eugene", -3.0, 0.88, "none"),
    "Караванщица Дуся": ("baya", -1.0, 1.06, "none"),
    # Изделие / Легенды
    "Шериф Лаптев": ("eugene", -2.5, 0.92, "none"),
    "Сестра Мирра": ("kseniya", -1.5, 0.85, "none"),
    "Варвара Кнут": ("baya", -1.5, 1.02, "none"),
    "Мастер Ёлка": ("xenia", 2.0, 1.12, "none"),
    "Аристарх Пыль": ("aidar", 2.0, 1.10, "none"),
    "Брат Фитиль": ("aidar", -0.5, 0.88, "none"),
    "Кирилл": ("aidar", 1.5, 1.06, "none"),
    "Нюра «Марка»": ("kseniya", -2.0, 0.96, "none"),
    "Картограф Евсей": ("aidar", -1.0, 0.93, "none"),
    "Жгут": ("aidar", 0.5, 1.02, "none"),
    "Король Покрышек": ("eugene", -2.0, 1.08, "none"),
    "Мать Атома": ("baya", -1.5, 0.92, "none"),
    "Бабка Зоя": ("kseniya", -2.5, 0.87, "ghoul_rasp"),
    "Пост-14 («Витязь»)": ("eugene", -3.0, 0.94, "helmet"),
    "Пост-14": ("eugene", -3.0, 0.94, "helmet"),
    "Алтын": ("eugene", -1.0, 0.92, "robot_warm"),
    "Лев Улыбин": ("aidar", 1.0, 1.12, "robot_warm"),
    # Союз
    "Комиссар Лидия Бравина": ("kseniya", -1.0, 0.96, "none"),
    "Капитан Тарас Гуменюк": ("eugene", -2.5, 0.95, "none"),
    "Полынь, Степная ходок": ("baya", -1.5, 0.95, "none"),
    "Полынь": ("baya", -1.5, 0.95, "none"),
    "Казначей Эммануил Шпак": ("aidar", 0.5, 1.02, "none"),
    "Зинаида «Плакат»": ("xenia", 0.0, 1.05, "none"),
    "Архивариус Ефим Летописец": ("eugene", -2.5, 0.85, "none"),
    "Юрко, дезертир": ("aidar", 1.5, 0.96, "none"),
    "Остап Гречко": ("eugene", -0.5, 0.98, "none"),
    "Обозник Савва": ("eugene", -0.5, 0.98, "none"),
    # Завтра
    "Директор": ("eugene", -1.5, 0.96, "loudspeaker"),
    "Скарлетт «Сияние»": ("baya", -2.0, 0.95, "none"),
    "Нинель Баргузина": ("kseniya", -2.0, 0.90, "none"),
    "Илья Баргузин": ("eugene", -2.5, 0.92, "none"),
    "Мастер Ладыга": ("eugene", -2.0, 0.96, "none"),
    "Эраст Вольный": ("aidar", -0.5, 1.02, "none"),
    "Гид-7": ("aidar", 2.0, 1.08, "robot_warm"),
    "Старшина": ("eugene", -1.0, 1.02, "robot_metallic"),
    "Постовой ПС-4": ("eugene", -1.0, 1.02, "robot_metallic"),
    "Регулировщик Жезл": ("eugene", -1.0, 1.02, "robot_metallic"),
    "Феликс": ("eugene", -1.5, 0.93, "ghoul_rasp"),
    "Ося Каплун": ("aidar", 1.5, 1.15, "none"),
    "Лёха «Гвоздь»": ("aidar", 0.5, 1.07, "none"),
    "Доктор Ада Кесс": ("kseniya", -1.5, 0.96, "none"),
    "Пятак": ("xenia", 2.5, 1.12, "none"),
    "Ростислав Прядко": ("aidar", 0.0, 0.98, "none"),
    "Робот «Петрушка»": ("xenia", 2.5, 1.06, "robot_warm"),
    # Убежища 156/163/174/189
    "Смотритель Платон Вершинин": ("eugene", -2.0, 0.93, "none"),
    "Платон Вершинин": ("eugene", -2.0, 0.93, "none"),
    "Ксения Вершинина": ("xenia", 1.0, 1.03, "none"),
    "Карп Дымов": ("eugene", -1.5, 0.99, "none"),
    "Доктор Белова": ("kseniya", -1.5, 0.93, "none"),
    "Радист Юра": ("aidar", 0.5, 1.03, "none"),
    "Повар Тамара": ("kseniya", -1.0, 0.98, "none"),
    "Садовница Оля": ("xenia", 1.0, 0.99, "none"),
    "Дед Захар": ("eugene", -3.5, 0.84, "none"),
    "Механик Щербак": ("eugene", -1.0, 0.97, "none"),
    "Людочка Зуева": ("baya", 1.0, 1.08, "none"),
    "Гоша Пестов": ("aidar", 1.5, 1.07, "none"),
    "Гриша Пестов": ("aidar", 1.5, 1.07, "none"),
    "Тёма": ("xenia", 3.0, 1.10, "none"),
    "Евдокия Рябова": ("kseniya", -1.5, 0.96, "none"),
    "Варя Рябова": ("xenia", 1.0, 1.03, "none"),
    "Доктор Мартын Сыч": ("eugene", -2.5, 0.90, "intercom"),
    "Инженер Остап Гуль": ("aidar", -0.5, 1.0, "none"),
    "«Дежурный» (Кречет)": ("aidar", -1.0, 0.96, "loudspeaker"),
    "Тётя Клава": ("kseniya", -1.0, 1.0, "none"),
    "Медсестра Ада": ("baya", 0.5, 1.02, "none"),
    "Сёма «Чёт» Бубнов": ("aidar", 1.0, 1.07, "none"),
    "«Туз»": ("eugene", -1.5, 0.95, "none"),
    "Охранник «Туза»": ("eugene", -1.5, 0.95, "none"),
    "Мадам Изольда": ("kseniya", -2.0, 0.90, "none"),
    "Тётя Роза": ("kseniya", -1.5, 0.95, "none"),
    "Фрол Трефилов": ("eugene", -2.0, 1.0, "none"),
    "Гена Трефилов": ("eugene", -2.0, 1.0, "none"),
    "Ася": ("xenia", 2.5, 1.06, "none"),
    # Ограбления H1–H4 и L09: пол и возраст — по облику жителя
    "Марта Копейка": ("kseniya", -0.5, 1.03, "none"),
    "Контролёр Тумба": ("baya", -1.5, 0.97, "none"),
    "Кассир Римма Аркадьевна": ("kseniya", -1.5, 0.95, "none"),
    "Сестра Накладная": ("baya", 0.0, 1.0, "none"),
    "Дозорный Счетовод": ("eugene", -2.0, 0.95, "none"),
    "Курьер Жетон": ("aidar", 1.0, 1.08, "none"),
    "Старший каравана Рябой": ("eugene", -1.0, 1.0, "none"),
    "Рыцарь Заклёпка": ("aidar", 0.5, 1.04, "helmet"),
    "Управляющий Пломбир": ("eugene", -1.0, 0.97, "ghoul_rasp"),
    "Ржавый": ("aidar", -1.0, 1.0, "none"),
    "Рация": ("aidar", 0.0, 1.02, "radio"),
    "Рация Синдиката": ("eugene", -0.5, 1.02, "radio"),
    "Сторож хранилища": ("aidar", -1.5, 0.98, "robot_metallic"),
    "Сторож шахты": ("aidar", -1.5, 0.98, "robot_metallic"),
    "Картотека": ("aidar", 0.0, 1.0, "robot_metallic"),
    "Подстанция": ("eugene", -1.0, 1.0, "loudspeaker"),
    "Банкомёт-Бар": ("aidar", 0.5, 1.04, "robot_metallic"),
}


def resolve_profile(who: str) -> tuple[str, float, float, str]:
    if who in WHO_PROFILES:
        return WHO_PROFILES[who]
    low = who.lower()
    if any(k in low for k in ("автомат", "банкомёт", "фотобудка", "табло", "пульт", "терминал", "панель", "сейф")):
        return ("aidar", 0.5, 1.04, "robot_metallic")
    if any(k in low for k in ("тревога", "предупреждение", "громкоговор", "сирена", "реактор")):
        return ("eugene", -1.5, 1.0, "loudspeaker")
    if any(k in low for k in ("радио", "эфир", "рация", "телевизор")):
        return ("aidar", 0.0, 1.02, "radio")
    if any(k in low for k in ("2077", "2075", "2071", "2066", "2063", "кассета", "плёнка")):
        if any(k in low for k in ("аня", "костя")):
            return ("xenia", 2.5, 1.05, "tape_2077")
        if any(k in low for k in ("нина", "оля", "люба", "зоя", "вера")):
            return ("baya", 0.0, 0.98, "tape_2077")
        return ("eugene", -1.0, 0.95, "tape_2077")
    if any(k in low for k in ("бабка", "тётя", "сестра", "мадам", "торговка", "кассирша", "медсестра", "садовница", "доктор белова")):
        return ("kseniya", -1.0, 0.96, "none")
    # Рассказчик / события мира (Убежище 156/163/174/189, Изделие, Чекпоинт, Водный конгресс и т.п.)
    return ("eugene", -1.5, 0.96, "none")


MONTHS_GEN = {
    1: "января", 2: "февраля", 3: "марта", 4: "апреля", 5: "мая", 6: "июня",
    7: "июля", 8: "августа", 9: "сентября", 10: "октября", 11: "ноября", 12: "декабря",
}


def num_ru(n: int) -> str:
    try:
        return num2words(n, lang="ru")
    except Exception:
        return " ".join(num2words(int(ch), lang="ru") for ch in str(n))


def normalize_ru(text: str) -> str:
    t = text.strip()
    t = re.sub(r"\(E дважды\)", "(Е дважды)", t)
    t = re.sub(r"\(E\)", "(Е)", t)
    replacements = [
        (r"\bDJ\b", "диджей"),
        (r"РУ-3", "Эр У три"),
        (r"ПС-4", "Пэ Эс четыре"),
        (r"СЮО\b", "Союза"),
        (r"КПП\b", "Ка Пэ Пэ"),
        (r"ТВ\b", "Тэ Вэ"),
        (r"ЭВМ\b", "Э Вэ Эм"),
        (r"МГц\b", "мегагерц"),
        (r"У-(\d+)", r"Убежище \1"),
        (r"0947-23", "ноль девять, четыре семь, двадцать три"),
        (r"№\s*", "номер "),
        (r"%", " процентов"),
        (r"\+", " плюс "),
        (r"−", " минус "),
        (r"/", ", "),
    ]
    for pat, rep in replacements:
        t = re.sub(pat, rep, t)

    t = re.sub(
        r"\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b",
        lambda m: f"{num_ru(int(m.group(1)))} {MONTHS_GEN.get(int(m.group(2)), num_ru(int(m.group(2))))} {num_ru(int(m.group(3)))}",
        t,
    )
    t = re.sub(
        r"\b(\d{1,2}):(\d{2})\b",
        lambda m: f"{num_ru(int(m.group(1)))} {'ноль ноль' if int(m.group(2)) == 0 else ('ноль ' + num_ru(int(m.group(2))) if int(m.group(2)) < 10 else num_ru(int(m.group(2))))}",
        t,
    )
    t = re.sub(r"\b(\d+),(\d+)\b", lambda m: f"{num_ru(int(m.group(1)))} и {num_ru(int(m.group(2)))}", t)
    t = re.sub(r"\b(\d{1,3})\s(\d{3})\b", lambda m: num_ru(int(m.group(1) + m.group(2))), t)

    def repl_ord(m):
        n, suf = int(m.group(1)), m.group(2)
        if suf in ("м", "ом") and n >= 10:
            return num2words(n, lang="ru", to="ordinal")[:-2] + "ом"
        if suf == "го" and n >= 10:
            return num2words(n, lang="ru", to="ordinal")[:-2] + "ого"
        if suf in ("й", "ый", "ой"):
            return num2words(n, lang="ru", to="ordinal")
        if suf == "х" and n >= 10:
            return num2words(n, lang="ru", to="ordinal")[:-2] + "ых"
        return num_ru(n)

    t = re.sub(r"\b(\d+)-(го|ом|ой|ый|м|й|х|е|я|ю)\b", repl_ord, t)
    t = re.sub(r"\b\d+\b", lambda m: num_ru(int(m.group(0))), t)

    latin_map = {"E": "Е", "N": "Эн", "L": "Эль", "R": "Эр", "Z": "Зет", "V": "Вэ", "F": "Эф"}
    t = re.sub(r"\b([A-Za-z])\b", lambda m: latin_map.get(m.group(1).upper(), m.group(1)), t)

    for ch in ("«", "»", "„", "“", "”", '"'):
        t = t.replace(ch, "")
    t = t.replace("[", ", ").replace("]", ", ").replace("—", " — ").replace("–", " — ")
    t = re.sub(r"[^а-яА-ЯёЁ\s.,!?;:()\-—…]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    if not re.search(r"[а-яА-ЯёЁ]", t):
        t = "Приём."
    if t[-1] not in ".!?…":
        t += "."
    return t


def split_sentences(text: str, max_len: int = 550) -> list[str]:
    if len(text) <= max_len:
        return [text]
    parts = re.split(r"(?<=[.!?…])\s+", text)
    chunks, buf = [], ""
    for p in parts:
        if not p:
            continue
        if len(buf) + len(p) + 1 <= max_len:
            buf = f"{buf} {p}".strip()
        else:
            if buf:
                chunks.append(buf)
            buf = p
    if buf:
        chunks.append(buf)
    return chunks or [text]


def synth_pcm(model, text: str, speaker: str) -> bytes:
    chunks = split_sentences(text)
    pcm_parts = []
    pause = b"\x00\x00" * int(SAMPLE_RATE * 0.22)
    for i, chunk in enumerate(chunks):
        audio = model.apply_tts(text=chunk, speaker=speaker, sample_rate=SAMPLE_RATE, put_accent=True, put_yo=True)
        vals = (audio.clamp(-1.0, 1.0) * 32767.0).to(torch.int16).cpu().tolist()
        pcm_parts.append(array.array("h", vals).tobytes())
        if i < len(chunks) - 1:
            pcm_parts.append(pause)
    return b"".join(pcm_parts)


def encode_ogg(ffmpeg_exe: str, pcm_bytes: bytes, out_path: Path, pitch_st: float, speed: float, post_fx: str) -> None:
    filters = []
    k = 2.0 ** (pitch_st / 12.0)
    atempo = speed / k
    if abs(pitch_st) > 0.05:
        filters.append(f"asetrate={int(round(SAMPLE_RATE * k))}")
        filters.append(f"aresample={SAMPLE_RATE}")
    if abs(atempo - 1.0) > 0.01:
        filters.append(f"atempo={max(0.55, min(1.85, atempo)):.4f}")
    filters.append(POST_FX_FILTERS.get(post_fx, POST_FX_FILTERS["none"]))
    af = ",".join(filters)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_wav = tmp.name
    try:
        with wave.open(tmp_wav, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm_bytes)
        subprocess.run(
            [
                ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error",
                "-i", tmp_wav, "-af", af, "-ac", "1", "-ar", "44100",
                "-c:a", "libvorbis", "-q:a", "3", str(out_path),
            ],
            check=True,
        )
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, help="Путь к v5_ru.pt")
    ap.add_argument("--cache", default="", help="Папка с уже сгенерированными <voiceKey>.ogg")
    ap.add_argument("--only", default="", help="Файл со списком кодов через пробел или с новой строки: озвучить только их")
    ap.add_argument("--force", action="store_true", help="Перегенерировать уже существующие файлы")
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    lines = json.loads(LINES_JSON.read_text(encoding="utf-8"))
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(args.cache) if args.cache else None
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    copied = 0
    skipped = 0
    todo: list[tuple[str, dict]] = []

    only = set(Path(args.only).read_text(encoding="utf-8").split()) if args.only else None
    for code, entry in sorted(lines.items()):
        if only is not None and code not in only:
            continue
        out_path = VOICE_DIR / f"{code}.ogg"
        if out_path.exists() and out_path.stat().st_size > 500 and not args.force:
            skipped += 1
            continue
        if cache_dir and not args.force:
            hit = next((cache_dir / f"{k}.ogg" for k in entry.get("keys", []) if (cache_dir / f"{k}.ogg").exists()), None)
            if hit:
                shutil.copy2(hit, out_path)
                copied += 1
                continue
        todo.append((code, entry))

    print(f"Всего в реплики.json: {len(lines)} | уже на месте: {skipped} | взято из кэша: {copied} | синтез: {len(todo)}", flush=True)
    if not todo:
        return

    torch.set_num_threads(4)
    t0 = time.time()
    model = torch.package.PackageImporter(args.model).load_pickle("tts_models", "model")
    model.to(torch.device("cpu"))
    print(f"Silero v5 загружен за {time.time() - t0:.2f}с", flush=True)

    t_start = time.time()
    errors: list[tuple[str, str, str]] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures: list[tuple[str, concurrent.futures.Future]] = []
        for idx, (code, entry) in enumerate(todo, 1):
            speaker, pitch, speed, post_fx = resolve_profile(entry["who"])
            norm_text = normalize_ru(entry["text"])
            try:
                pcm = synth_pcm(model, norm_text, speaker)
            except Exception as e:
                errors.append((code, norm_text, f"TTS: {e}"))
                continue
            fut = pool.submit(encode_ogg, ffmpeg_exe, pcm, VOICE_DIR / f"{code}.ogg", pitch, speed, post_fx)
            futures.append((code, fut))
            if idx % 30 == 0 or idx == len(todo):
                print(f"  [{idx}/{len(todo)}] синтезировано ({time.time() - t_start:.1f}с)", flush=True)

        for code, fut in futures:
            try:
                fut.result()
            except Exception as e:
                errors.append((code, "", f"FFMPEG: {e}"))

    total_bytes = sum(p.stat().st_size for p in VOICE_DIR.glob("*.ogg"))
    print(f"\nГотово за {time.time() - t_start:.1f}с! Ошибок: {len(errors)}. Всего в озвучка/: {len(list(VOICE_DIR.glob('*.ogg')))} файлов ({total_bytes / 1024 / 1024:.2f} МБ)")
    if errors:
        for code, txt, err in errors[:20]:
            print(f"  ERR {code}: {err} | {txt[:100]}")
        sys.exit(1)


if __name__ == "__main__":
    main()
