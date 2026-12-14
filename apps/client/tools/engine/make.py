# Звуки машин, посчитанные по устройству двигателя (записей CC0 подходящего качества в наборах не нашлось):
# вспышки цилиндров со своим разбросом, выхлоп с резонансами трубы, шум клапанов; шины по грунту; гудки из рожков.
# python apps/client/tools/engine/make.py — пишет public/assets/sfx/car_*.ogg (нужны numpy и ffmpeg). Петли бесшовные: свёртка круговая.
import numpy as np, subprocess, pathlib
SR = 44100; OUT = pathlib.Path(__file__).parents[2] / 'public/assets/sfx'; rng = np.random.default_rng(77)
def save(name, x, peak=0.8):
    x = x / np.abs(x).max() * peak
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', str(OUT / f'{name}.ogg')], input=x.astype('<f4').tobytes(), check=True)
def spec(x, f): X = np.fft.rfft(x); return np.fft.irfft(X * f(np.fft.rfftfreq(len(x), 1 / SR)), len(x))
def peak(f, c, q, g): return g / np.sqrt((1 - (f / c) ** 2) ** 2 + (f / (c * q)) ** 2 + 1e-9)
def noise(n): return rng.standard_normal(n)
def engine(name, rpm, cyl, sec, body, rasp, uneven, tone=2200):
    cyc = 120 / rpm; n = round(sec / cyc); L = int(n * cyc * SR); x = np.zeros(L); amp = 1 + uneven * rng.standard_normal(cyl); off = uneven * 0.12 * rng.standard_normal(cyl)
    k = np.arange(int(0.03 * SR)) / SR; puff = noise(len(k)) * np.exp(-k / 0.0045)
    for c in range(n):
        for i in range(cyl):
            t = (c + (i + off[i] + 0.02 * rng.standard_normal()) / cyl) * cyc * SR; a = amp[i] * (1 + 0.1 * rng.standard_normal()); idx = (int(t) + np.arange(len(k))) % L
            x[idx] += a * (np.exp(-k / 0.0032) * np.sin(2 * np.pi * 95 * k + 0.6) * 1.6 + rasp * np.roll(puff, rng.integers(0, 200)) * 0.5)
    y = spec(x, lambda f: (sum(peak(f, c, q, g) for c, q, g in body) + 0.12) / (1 + (f / tone) ** 2.2) * (f > 28))
    y = y / np.abs(y).max(); y = np.tanh(y * 2.4)
    y += 0.03 * spec(noise(L), lambda f: (f > 1500) / (1 + (f / 5000) ** 4)) * (0.6 + 0.4 * np.sin(2 * np.pi * np.arange(L) / L * n * cyl / 2)); save(name, y)
engine('car_farmer', 1500, 6, 2.6, [(62, 2.5, 1.5), (150, 3, 1.0), (410, 4, 0.5), (900, 3, 0.22)], 0.5, 0.18)
engine('car_kometa', 1700, 8, 2.6, [(70, 2, 1.6), (190, 3, 0.8), (520, 3, 0.3)], 0.25, 0.10, 1500)
engine('car_sand', 2100, 4, 2.4, [(95, 2.5, 1.0), (240, 4, 1.1), (760, 4, 0.8), (1700, 3, 0.4)], 0.9, 0.22, 3600)
# свист атомной турбины «Кометы»: несколько близких тонов с биением и шум лопаток
L = int(2.5 * SR); t = np.arange(L) / SR; h = sum(g * np.sin(2 * np.pi * round(f * 2.5) / 2.5 * t + p) for f, g, p in [(310, 1, 0), (312, .7, 1), (620, .35, 2), (931, .2, 0), (1244, .12, 1)])
save('car_hum', h + 0.5 * spec(noise(L), lambda f: peak(f, 1240, 9, 0.12) + peak(f, 2500, 6, 0.05)), 0.5)
# шины по песку и гравию: шум с частыми мелкими щелчками камней
L = int(3 * SR); g = spec(noise(L), lambda f: (f > 180) / (1 + (f / 900) ** 1.5)); c = np.zeros(L); idx = rng.integers(0, L, 900); c[idx] = rng.gamma(0.6, 1, 900); c = spec(c, lambda f: peak(f, 2400, 2, 1) + peak(f, 900, 2, .7))
save('car_gravel', g / np.abs(g).max() + 0.8 * c / np.abs(c).max(), 0.6)
g = spec(noise(L), lambda f: peak(f, 620, 5, 1) + peak(f, 1500, 4, .5) + peak(f, 240, 2, .8)); env = 1 + 0.5 * spec(noise(L), lambda f: (f < 18) * (f > 2) * 40.0); save('car_skid', g * np.clip(env, .2, 2) + 0.4 * g.std() / c.std() * c, 0.7)
# гудки: два рожка, пищалка и колыбельная «Кометы»
def horn(freqs, sec, vib=0.0):
    t = np.arange(int(sec * SR)) / SR; y = np.zeros(len(t))
    for f in freqs:
        for k in range(1, 22): y += np.sin(2 * np.pi * f * k * t + vib * np.sin(2 * np.pi * 5.5 * t) * k + k * 1.3) / k ** 0.75 * (1 / (1 + ((f * k - 1100) / 900) ** 2) + 0.25)
    return y * np.minimum(1, t / 0.02) * np.minimum(1, (sec - t) / 0.06)
save('horn_farmer', horn([311, 392], 0.75)); save('horn_sand', np.concatenate([horn([466], .14), np.zeros(2600), horn([466], .3)]))
save('horn_kometa', np.concatenate([horn([f, f * 1.2599], d, .02) for f, d in [(392, .2), (494, .2), (587, .2), (784, .45)]]))
