"""Свои PBR-наборы для мира: цвет, ARM (R — затенение, G — шероховатость, B — металл), нормали GL.

Всё рисуется из шума прямо здесь, без чужих картинок: лицензия CC0, как у остальных ассетов.
Шум считается через БПФ — края совпадают сами, плитка повторяется без шва.
Запуск: python3 apps/client/tools/tex/make.py [имя ...] — файлы ложатся в apps/client/public/assets/tex.

Наборы для покраски через color у pbr() (штукатурка, крашеный лист, доски под краской) нарисованы светлыми
и почти серыми: цвет даёт материал, текстура — только грязь, сколы и рельеф.
"""
import os
import sys

import numpy as np
from PIL import Image

N = 1024
OUT = os.environ.get('TEX_OUT') or os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'tex')
fx = np.fft.fftfreq(N)[None, :]
fy = np.fft.fftfreq(N)[:, None]
RAD = np.sqrt(fx * fx + fy * fy)
RAD[0, 0] = 1
YY, XX = np.mgrid[0:N, 0:N] / N


def noise(seed, beta=2.0, lo=0.0, hi=0.5, sx=1.0, sy=1.0):
    """Бесшовный шум 0..1 со спектром 1/f^beta; sx, sy — растяжка по осям (волокна, потёки)"""
    r = np.random.default_rng(seed)
    w = r.normal(size=(N, N)) + 1j * r.normal(size=(N, N))
    f = np.sqrt((fx / sx) ** 2 + (fy / sy) ** 2)
    f[0, 0] = 1
    amp = f ** (-beta / 2)
    amp[(RAD < lo) | (RAD > hi)] = 0
    amp[0, 0] = 0
    n = np.real(np.fft.ifft2(w * amp))
    n -= n.min()
    return n / (n.max() + 1e-9)


def blur(a, px):
    """Размытие гауссом через БПФ, бесшовно"""
    g = np.exp(-2 * (np.pi * px) ** 2 * (fx * fx + fy * fy))
    if a.ndim == 3:
        return np.stack([blur(a[..., i], px) for i in range(a.shape[2])], -1)
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def ss(a, e0, e1):
    t = np.clip((a - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def cells(seed, n, jitter=1.0, sx=1.0):
    """Ячейки Вороного на торе: (F1, F2, номер ячейки); sx < 1 сплющивает ячейки по x"""
    r = np.random.default_rng(seed)
    pts = r.random((n, 2))
    k = int(round(np.sqrt(n)))
    if jitter < 1 and k * k == n and sx == 1.0:
        # быстрая сетка 3×3 соседей: в 100+ раз быстрее перебора всех n точек и точна при jitter < 1
        off = 0.5 + (pts.reshape(k, k, 2) - 0.5) * jitter
        gx = np.floor(XX * k).astype(np.int32)
        gy = np.floor(YY * k).astype(np.int32)
        fx0 = XX * k - gx
        fy0 = YY * k - gy
        f1 = np.full((N, N), 9.0)
        f2 = np.full((N, N), 9.0)
        idx = np.zeros((N, N), np.int32)
        for dy in (-1, 0, 1):
            ny = (gy + dy) % k
            for dx in (-1, 0, 1):
                nx = (gx + dx) % k
                px = dx + off[ny, nx, 0] - fx0
                py = dy + off[ny, nx, 1] - fy0
                d = np.sqrt(px * px + py * py) / k
                closer = d < f1
                f2 = np.where(closer, f1, np.minimum(f2, d))
                idx = np.where(closer, ny * k + nx, idx)
                f1 = np.where(closer, d, f1)
        return f1, f2, idx
    if jitter < 1 and k * k == n:   # сетка со сдвигом: ячейки ровнее, без мелких осколков у углов
        g = np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2)
        pts = (g + 0.5 + (pts - 0.5) * jitter) / k
    f1 = np.full((N, N), 9.0)
    f2 = np.full((N, N), 9.0)
    idx = np.zeros((N, N), np.int32)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(XX - px)
        dx = np.minimum(dx, 1 - dx) / sx
        dy = np.abs(YY - py)
        dy = np.minimum(dy, 1 - dy)
        d = np.sqrt(dx * dx + dy * dy)
        closer = d < f1
        f2 = np.where(closer, f1, np.minimum(f2, d))
        idx = np.where(closer, i, idx)
        f1 = np.where(closer, d, f1)
    return f1, f2, idx


def cracks(seed, n, width=0.0018, wobble=0.012):
    """Сетка трещин: границы ячеек, искривлённые шумом. 1 — трещина"""
    w1 = noise(seed + 1, 2.2) - 0.5
    w2 = noise(seed + 2, 2.2) - 0.5
    global XX, YY
    ox, oy = XX, YY
    XX = (ox + w1 * wobble * 8) % 1
    YY = (oy + w2 * wobble * 8) % 1
    f1, f2, _ = cells(seed, n)
    XX, YY = ox, oy
    return 1 - ss(f2 - f1, width * 0.3, width)


def bricks(rows, cols, mortar, seed, offset=0.5):
    """Кладка: (маска раствора 0..1, номер кирпича, u и v внутри кирпича)"""
    r = np.random.default_rng(seed)
    row = np.floor(YY * rows).astype(int)
    shift = (row % 2) * offset / cols
    u = (XX + shift) * cols
    col = np.floor(u).astype(int) % cols
    fu = u - np.floor(u)
    fv = YY * rows - row
    edge = np.minimum(np.minimum(fu, 1 - fu) / cols * rows, np.minimum(fv, 1 - fv))
    m = 1 - ss(edge, mortar * 0.4, mortar)
    jit = r.random((rows, cols))
    return m, jit[row % rows, col], fu, fv


def normal_of(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)   # GL: зелёный вверх, строки картинки идут вниз
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def ao_of(h, k=1.0):
    c = h - blur(h, 6)
    return np.clip(1 + c * 4 * k, 0.45, 1)


def save(name, color, height, rough, metal=0.0, ao=None, nstr=6.0, q=82):
    os.makedirs(OUT, exist_ok=True)
    color = np.clip(color, 0, 1)
    ao = ao_of(height) if ao is None else ao
    rough = np.broadcast_to(rough, height.shape)
    metal = np.broadcast_to(metal, height.shape)
    arm = np.stack([ao, np.clip(rough, 0.04, 1), np.clip(metal, 0, 1)], -1)
    to8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    to8(color ** (1 / 2.2)).save(f'{OUT}/{name}_Diffuse.webp', quality=q, method=6)
    to8(arm).save(f'{OUT}/{name}_arm.webp', quality=q, method=6)
    to8(normal_of(height, nstr)).save(f'{OUT}/{name}_nor_gl.webp', quality=q, method=6)
    print(name, 'ok')


def rgb(*c):
    """sRGB 0..255 → линейный цвет"""
    return (np.array(c, float) / 255) ** 2.2


def mix(a, b, t):
    t = t[..., None] if np.ndim(t) == 2 else t
    return a * (1 - t) + b * t


def grime(seed, amount=0.25):
    """Пятна грязи 0..1 (1 — грязно): крупные облака и мелкая крошка"""
    big = noise(seed, 2.4, hi=0.05)
    small = noise(seed + 9, 1.2)
    return np.clip(ss(big, 0.45, 0.85) * amount * 2 + (small - 0.5) * 0.15, 0, 1)


def streaks(seed, density=0.5):
    """Вертикальные потёки (дождь, ржавчина): длинный шум по y. 1 — потёк"""
    s = noise(seed, 2.0, sx=1.0, sy=0.03)
    return ss(s, 1 - 0.25 * density, 1.0) * (0.4 + 0.6 * noise(seed + 3, 2.5, hi=0.03))


# ——— наборы ———

def silicate_brick():
    """Белый силикатный кирпич, кладка с перевязкой: 16 рядов × 4 кирпича на 1,2 м"""
    m, jit, fu, fv = bricks(16, 4, 0.06, 11)
    grain = noise(12, 1.0)
    chips = ss(noise(13, 1.6), 0.78, 0.86) * (1 - m)
    base = mix(rgb(214, 210, 196), rgb(190, 186, 172), jit)
    base = base * (0.9 + 0.12 * grain[..., None])
    soot = grime(14, 0.35) + streaks(15, 0.6) * 0.5
    col = mix(base, rgb(120, 116, 104), m * 0.9)
    col = mix(col, rgb(150, 140, 120), chips * 0.6)
    col = col * (1 - 0.45 * np.clip(soot, 0, 1)[..., None])
    h = (1 - m) * 0.7 + grain * 0.12 - chips * 0.3
    save('silicate_brick', col, h, 0.86 + 0.1 * m, nstr=10)


def slate_corrugated():
    """Шифер: серый волнистый асбоцементный лист, 8 волн на 1,4 м, лишайник и потёки"""
    wave = 0.5 + 0.5 * np.cos(XX * 2 * np.pi * 8)
    sheet = ss(np.abs(((YY * 2) % 1) - 0.02), 0.0, 0.012)   # нахлёст листов поперёк
    grain = noise(21, 1.1)
    lich = ss(noise(22, 2.3, hi=0.08) * 0.7 + noise(23, 1.4) * 0.3, 0.62, 0.72)
    moss = ss(noise(24, 2.2, hi=0.1), 0.7, 0.8) * (1 - wave)
    dirt = streaks(25, 0.8) + grime(26, 0.3)
    col = rgb(150, 150, 142) * (0.88 + 0.16 * grain[..., None])
    col = col * (0.8 + 0.2 * wave[..., None])
    col = mix(col, rgb(105, 104, 98), np.clip(dirt, 0, 1) * 0.7)
    col = mix(col, rgb(170, 160, 118), lich * 0.45)
    col = mix(col, rgb(78, 86, 52), moss * 0.45)
    col = col * (0.6 + 0.4 * sheet[..., None])
    h = wave * 1.0 + grain * 0.05 + lich * 0.05 - (1 - sheet) * 0.3
    save('slate_corrugated', col, h, 0.9, nstr=2.2)


def corrugated_painted():
    """Профлист под краску: светлая выгоревшая краска, у волн сколы и ржавые потёки. Цвет даёт pbr({color})"""
    wave = 0.5 + 0.5 * np.sin(XX * 2 * np.pi * 10)
    crest = ss(wave, 0.75, 1.0)
    chip = ss(noise(31, 1.8) * 0.6 + noise(32, 2.4, hi=0.06) * 0.4 + crest * 0.15, 0.66, 0.7)
    rust = ss(streaks(33, 0.5) * 0.7 + chip * 0.8, 0.35, 0.9)
    fade = noise(34, 2.4, hi=0.05)
    paint = rgb(226, 222, 212) * (0.86 + 0.14 * fade[..., None])
    col = mix(paint, rgb(132, 72, 38), rust * 0.85)
    col = mix(col, rgb(86, 50, 30), chip)
    col = col * (0.82 + 0.18 * wave[..., None])
    h = wave + chip * 0.05
    save('corrugated_painted', col, h, 0.55 + 0.4 * rust, metal=0.35 * (1 - rust), nstr=2.5)


def asphalt_cracked():
    """Старый асфальт: щебень в битуме, сетка трещин, заплаты"""
    agg = noise(41, 0.4)
    stones = ss(noise(42, 0.8), 0.6, 0.75)
    cr = cracks(43, 22, 0.0022)
    patch = ss(noise(44, 2.6, hi=0.03), 0.62, 0.64)
    worn = noise(45, 2.2, hi=0.06)
    col = rgb(72, 70, 66) * (0.8 + 0.3 * agg[..., None])
    col = mix(col, rgb(130, 124, 112), stones * (0.4 + 0.5 * worn))
    col = mix(col, rgb(44, 43, 42), patch * 0.85)
    col = mix(col, rgb(24, 22, 20), cr)
    h = stones * 0.3 + agg * 0.2 - cr * 0.8 + patch * 0.15
    save('asphalt_cracked', col, h, 0.92 - 0.1 * patch, nstr=5)


def concrete_panel():
    """Панель серого бетона: гладкая, раковины, следы опалубки, ржавые потёки от закладных"""
    grain = noise(51, 1.0)
    pores = ss(noise(52, 0.6), 0.86, 0.9)
    form = 0.5 + 0.5 * np.sin(YY * 2 * np.pi * 6 + noise(53, 2, hi=0.02) * 2)
    tie = np.zeros((N, N))
    for cx, cy in [(0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)]:
        d = np.hypot(np.minimum(np.abs(XX - cx), 1 - np.abs(XX - cx)), np.minimum(np.abs(YY - cy), 1 - np.abs(YY - cy)))
        tie = np.maximum(tie, 1 - ss(d, 0.006, 0.01))
        run = (np.abs(XX - cx) < 0.006 + 0.004 * noise(54, 2)) & (((YY - cy) % 1) < 0.22)
        tie = np.maximum(tie, run * (1 - ((YY - cy) % 1) / 0.22) * 0.5)
    dirt = grime(55, 0.3) + streaks(56, 0.5) * 0.4
    col = rgb(164, 162, 154) * (0.88 + 0.14 * grain[..., None] + 0.03 * form[..., None])
    col = mix(col, rgb(110, 108, 100), np.clip(dirt, 0, 1) * 0.6)
    col = mix(col, rgb(120, 70, 38), tie * 0.8)
    col = mix(col, rgb(70, 68, 64), pores)
    h = grain * 0.15 + form * 0.04 - pores * 0.5
    save('concrete_panel', col, h, 0.9 - 0.05 * form, nstr=6)


def plaster_peeling():
    """Крашеная штукатурка под цвет: местами отвалилась до серой подложки и кирпича"""
    grain = noise(61, 1.3)
    peel_n = noise(62, 2.0, hi=0.12) * 0.75 + noise(63, 1.4) * 0.25
    peel = ss(peel_n, 0.62, 0.635)
    deep = ss(peel_n, 0.71, 0.72)
    m, jit, _, _ = bricks(20, 4, 0.07, 64)
    dirt = grime(65, 0.3) + streaks(66, 0.5) * 0.35
    paint = rgb(232, 228, 218) * (0.88 + 0.12 * grain[..., None])
    under = rgb(176, 170, 158) * (0.85 + 0.2 * noise(67, 1.0)[..., None])
    brick = mix(rgb(150, 74, 52), rgb(120, 60, 44), jit)
    brick = mix(brick, rgb(150, 142, 126), m)
    col = mix(paint, under, peel)
    col = mix(col, brick, deep)
    col = col * (1 - 0.4 * np.clip(dirt, 0, 1)[..., None])
    edge = ss(peel_n, 0.6, 0.62) * (1 - peel)
    col = col * (1 - 0.3 * edge[..., None])
    h = -peel * 0.4 - deep * 0.3 + grain * 0.08 + edge * 0.1 - deep * m * 0.2
    save('plaster_peeling', col, h, 0.88 + 0.08 * peel, nstr=8)


def paint_chipped_metal():
    """Крашеный металл под цвет: сколы до ржавчины по краям, царапины"""
    fade = noise(71, 2.4, hi=0.05)
    chipn = noise(72, 1.7) * 0.55 + noise(73, 2.4, hi=0.08) * 0.45
    chip = ss(chipn, 0.63, 0.65)
    rust_halo = ss(chipn, 0.56, 0.63) * (1 - chip)
    scr = ss(noise(74, 1.5, sx=1, sy=0.02), 0.93, 0.96) + ss(noise(75, 1.5, sx=0.02, sy=1), 0.94, 0.97)
    st = streaks(76, 0.6)
    paint = rgb(224, 222, 214) * (0.86 + 0.14 * fade[..., None])
    rust = mix(rgb(120, 58, 30), rgb(86, 44, 26), noise(77, 1.2))
    col = mix(paint, rgb(170, 120, 90), rust_halo * 0.35)
    col = mix(col, rgb(140, 90, 60), st * 0.5)
    col = mix(col, rust, chip)
    col = mix(col, rgb(150, 150, 150), np.clip(scr, 0, 1) * (1 - chip) * 0.5)
    h = -chip * 0.25 + noise(78, 1.0) * 0.04 * chip - np.clip(scr, 0, 1) * 0.05
    save('paint_chipped_metal', col, h, 0.45 + 0.45 * chip + 0.1 * fade, metal=0.6 * (1 - chip) * 0 + 0.15 * chip, nstr=6)


def galvanized_sheet():
    """Оцинковка: блёстки цинка, белые пятна окисла, потёки"""
    f1, f2, idx = cells(81, 900)
    r = np.random.default_rng(82).random(900)
    spangle = r[idx]
    ox = ss(noise(83, 2.3, hi=0.06), 0.6, 0.8)
    st = streaks(84, 0.5)
    col = rgb(168, 172, 172) * (0.9 + 0.1 * spangle[..., None])
    col = mix(col, rgb(206, 206, 198), ox * 0.7)
    col = mix(col, rgb(100, 96, 88), st * 0.4)
    h = spangle * 0.03 + ox * 0.04
    save('galvanized_sheet', col, h, 0.35 + 0.15 * spangle + 0.4 * ox, metal=0.9 - 0.5 * ox, nstr=4)


def plywood():
    """Фанера: листы 1×1 м (на плитку 2×2), слои по кромкам, разводы воды, крупные волокна"""
    sheet_u = (XX * 2) % 1
    sheet_v = (YY * 2) % 1
    sid = (np.floor(XX * 2) + 2 * np.floor(YY * 2)).astype(int)
    seam = 1 - ss(np.minimum(np.minimum(sheet_u, 1 - sheet_u), np.minimum(sheet_v, 1 - sheet_v)), 0.002, 0.006)
    fib = noise(91, 1.6, sx=1.0, sy=0.04)
    rings = 0.5 + 0.5 * np.sin((XX * 30 + fib * 6 + noise(92, 2.2, hi=0.04) * 10) * 2 * np.pi)
    tone = np.array([0.95, 1.05, 0.9, 1.0])[sid % 4]
    water = ss(noise(93, 2.4, hi=0.05), 0.5, 0.85)
    col = rgb(190, 150, 104) * tone[..., None] * (0.82 + 0.12 * rings[..., None] + 0.1 * fib[..., None])
    col = mix(col, rgb(120, 92, 64), water * 0.55)
    col = mix(col, rgb(46, 36, 26), seam)
    col = col * (1 - 0.3 * grime(94, 0.2)[..., None])
    h = rings * 0.05 + fib * 0.08 - seam * 0.6
    save('plywood', col, h, 0.82, nstr=6)


def tarp_canvas():
    """Брезент: полотняное плетение, складки, выгоревшие и грязные места. Светлый — красить через color"""
    wu = 0.5 + 0.5 * np.sin(XX * 2 * np.pi * 220)
    wv = 0.5 + 0.5 * np.sin(YY * 2 * np.pi * 220)
    chk = np.where((np.floor(XX * 220) + np.floor(YY * 220)) % 2 == 0, wu, wv)
    fold = noise(101, 2.6, hi=0.04)
    folds = ss(fold, 0.2, 0.8)
    dirt = grime(102, 0.3)
    col = rgb(206, 196, 170) * (0.84 + 0.12 * chk[..., None] + 0.08 * folds[..., None])
    col = mix(col, rgb(120, 104, 80), dirt * 0.7)
    h = chk * 0.15 + folds * 0.25
    save('tarp_canvas', col, h, 0.95, nstr=2)


def tile_ceramic():
    """Кафель 15×15 см (12 на 1,8 м), глазурь, грязные швы, сколы и битые плитки"""
    m, jit, fu, fv = bricks(12, 12, 0.05, 111, offset=0.0)
    r = np.random.default_rng(112)
    broken = jit > 0.965
    chip = ss(noise(113, 1.4), 0.8, 0.83) * (1 - m)
    crack = cracks(114, 40, 0.0015) * (jit > 0.85)
    col = rgb(222, 222, 212) * (0.94 + 0.08 * jit[..., None])
    col = mix(col, rgb(120, 112, 96), m * 0.9)
    col = mix(col, rgb(150, 146, 136), chip)
    col = mix(col, rgb(70, 66, 60), crack * 0.8)
    col = mix(col, rgb(130, 124, 112) * (0.8 + 0.3 * noise(115, 1.0)[..., None]), broken.astype(float))
    col = col * (1 - 0.35 * grime(116, 0.25)[..., None])
    h = (1 - m) * 0.4 - chip * 0.2 - broken * 0.3 - crack * 0.2
    rough = np.where(broken | (m > 0.5), 0.92, 0.18 + 0.25 * grime(116, 0.25))
    save('tile_ceramic', col, h, rough, nstr=8)


def linoleum_worn():
    """Линолеум «под паркет», протёртый до основы на ходу"""
    m, jit, fu, fv = bricks(8, 2, 0.008, 121, offset=0.5)
    pattern = mix(rgb(150, 104, 66), rgb(118, 78, 48), jit)
    fib = noise(122, 1.5, sx=1.0, sy=0.05)
    wear = ss(noise(123, 2.6, hi=0.03) * 0.8 + noise(124, 1.2) * 0.2, 0.6, 0.75)
    col = pattern * (0.86 + 0.14 * fib[..., None])
    col = mix(col, rgb(70, 50, 36), m * 0.7)
    col = mix(col, rgb(120, 112, 98), wear * 0.75)
    col = col * (1 - 0.25 * grime(125, 0.2)[..., None])
    h = -m * 0.2 - wear * 0.05
    save('linoleum_worn', col, h, 0.4 + 0.45 * wear, nstr=3)


def roofing_felt():
    """Рубероид: чёрный битум с посыпкой, полосы внахлёст по 1 м, вздутия"""
    strip = (YY * 2) % 1
    lap = ss(strip, 0.0, 0.03) * (1 - ss(strip, 0.95, 1.0))
    grit = noise(131, 0.2)
    sand = ss(noise(132, 0.5), 0.7, 0.8)
    blister = ss(noise(133, 2.4, hi=0.05), 0.7, 0.85)
    col = rgb(56, 54, 50) * (0.8 + 0.4 * grit[..., None])
    col = mix(col, rgb(120, 112, 98), sand * 0.5)
    col = mix(col, rgb(90, 84, 74), grime(134, 0.3) * 0.5)
    col = col * (0.7 + 0.3 * lap[..., None])
    h = grit * 0.1 + blister * 0.15 - (1 - lap) * 0.3
    save('roofing_felt', col, h, 0.88, nstr=4)


def gravel_fine():
    """Мелкий щебень и гравий россыпью"""
    f1, f2, idx = cells(141, 1600, 0.85)
    r = np.random.default_rng(142).random((1600, 3))
    stone = ss(f2 - f1, 0.0, 0.012) ** 0.6
    shade = r[idx, 0]
    col = mix(rgb(150, 138, 118), rgb(110, 104, 96), shade) * (0.85 + 0.15 * r[idx, 1][..., None])
    col = mix(rgb(80, 70, 58), col, stone)
    h = stone * (0.6 + 0.4 * r[idx, 2])
    save('gravel_fine', col, h, 0.95, nstr=4)


def cobblestone():
    """Брусчатка: камни-ячейки, песок в швах, сглаженные верхушки"""
    f1, f2, idx = cells(151, 144, 0.8)
    r = np.random.default_rng(152).random((144, 2))
    edge = ss(f2 - f1, 0.004, 0.03)
    dome = edge ** 0.5
    col = mix(rgb(128, 120, 108), rgb(96, 92, 88), r[idx, 0]) * (0.86 + 0.14 * noise(153, 1.0)[..., None])
    col = mix(rgb(132, 118, 92), col, ss(edge, 0.0, 0.15))
    col = col * (1 - 0.3 * grime(154, 0.25)[..., None])
    h = dome + noise(155, 1.2) * 0.05
    save('cobblestone', col, h, 0.85 - 0.15 * dome * r[idx, 1], nstr=3)


def cracked_mud():
    """Пересохшая глина: полигоны с приподнятыми краями, вторичные трещины, песок в щелях"""
    w1 = noise(165, 2.2) - 0.5
    w2 = noise(166, 2.2) - 0.5
    global XX, YY
    ox, oy = XX, YY
    XX = (ox + w1 * 0.045) % 1
    YY = (oy + w2 * 0.045) % 1
    f1, f2, idx = cells(161, 144, 0.85)
    f1s, f2s, _ = cells(167, 529, 0.9)
    XX, YY = ox, oy
    r = np.random.default_rng(162).random(144)
    edge = f2 - f1
    gap = 1 - ss(edge, 0.003, 0.014)
    sub = (1 - ss(f2s - f1s, 0.001, 0.0055)) * 0.65 * (1 - gap)
    curl = ss(edge, 0.01, 0.032) * (1 - ss(edge, 0.032, 0.095))   # приподнятый край пересохшей пластины
    grain = noise(163, 0.9)
    peb = ss(noise(168, 0.5), 0.78, 0.88) * (1 - gap)
    col = rgb(166, 136, 98) * (0.84 + 0.16 * r[idx][..., None] + 0.12 * grain[..., None])
    col = mix(col, rgb(188, 160, 120), curl * 0.35 + peb * 0.35)
    col = mix(col, rgb(86, 66, 46), np.clip(gap + sub * 0.65, 0, 1))
    col = mix(col, rgb(146, 122, 88), gap * ss(noise(169, 1.4), 0.45, 0.75) * 0.45)   # песок, наметённый в швы
    h = 0.5 + curl * 0.28 + grain * 0.08 + peb * 0.14 - gap * 0.78 - sub * 0.32
    save('cracked_mud', col, h, 0.92 + 0.06 * gap, nstr=7.5)


def wasteland_sand():
    """Песок пустоши: ветровая рябь, угловатая мелкая галька, зерно и тонкие сухие трещинки"""
    global XX, YY
    warp = (noise(181, 2.3, hi=0.05) - 0.5) * 0.08 + (noise(182, 1.5, hi=0.14) - 0.5) * 0.02
    rip = 0.5 + 0.5 * np.sin((XX * 12 + YY * 3 + warp * 15) * 2 * np.pi)
    rip = rip ** 1.35   # чуть острее гребни, положе ложбинки — как настоящая ветровая рябь
    rip2 = 0.5 + 0.5 * np.sin((XX * 26 - YY * 5 + warp * 22) * 2 * np.pi)
    ripple = rip * 0.78 + rip2 * 0.22
    # угловатые камешки: искажаем координаты шумом до расчёта Вороного — осколки вместо кружочков
    jw1 = (noise(180, 1.4, hi=0.22) - 0.5) * 0.028
    jw2 = (noise(179, 1.4, hi=0.22) - 0.5) * 0.028
    ox, oy = XX, YY
    XX, YY = (ox + jw1) % 1, (oy + jw2) % 1
    f1a, f2a, ia = cells(183, 900, 0.92)
    f1b, f2b, ib = cells(185, 2500, 0.92)
    XX, YY = ox, oy
    ra = np.random.default_rng(184).random((900, 3))
    peb_shape = ss(f2a - f1a, 0.002, 0.011) * ss(0.011 - f1a, 0.0, 0.004)
    peb_mask = (ra[ia, 0] > 0.84).astype(float) * peb_shape
    rb = np.random.default_rng(186).random((2500, 2))
    grit_mask = (rb[ib, 0] > 0.70).astype(float) * ss(0.0055 - f1b, 0.0, 0.0025)
    fine = noise(187, 0.35)
    med = noise(190, 1.25)
    patches = noise(188, 2.4, hi=0.06)
    cr = cracks(189, 64, 0.0011, 0.012) * ss(patches, 0.45, 0.75) * 0.65
    # песок палитры пустоши (STYLE.md §2) с выраженным зерном и тенью в ложбинках ряби
    base = mix(rgb(178, 148, 106), rgb(144, 116, 80), ss(patches, 0.28, 0.76))
    base = base * (0.78 + 0.22 * ripple[..., None] + 0.14 * med[..., None] + 0.12 * fine[..., None])
    peb_col = mix(rgb(112, 102, 88), rgb(192, 178, 152), ra[ia, 2]) * (0.85 + 0.3 * fine[..., None])
    grit_col = mix(rgb(96, 82, 64), rgb(172, 154, 126), rb[ib, 1])
    col = mix(base, grit_col, grit_mask * 0.72)
    col = mix(col, peb_col, peb_mask * 0.92)
    col = mix(col, rgb(76, 60, 42), cr * 0.85)
    h = ripple * 0.42 + med * 0.18 + fine * 0.14 + grit_mask * 0.22 + peb_mask * (0.45 + 0.35 * ra[ia, 1]) - cr * 0.55
    rough = np.clip(0.96 - 0.14 * peb_mask - 0.06 * grit_mask, 0.72, 0.98)
    save('wasteland_sand', col, h, rough, nstr=8.5)


def wasteland_loam():
    """Каменистый суглинок пустоши: утоптанная земля, комки, угловатый щебень и сеть микротрещин"""
    global XX, YY
    clump = noise(191, 1.7, hi=0.2)
    fine = noise(192, 0.35)
    jw1 = (noise(197, 1.3, hi=0.24) - 0.5) * 0.03
    jw2 = (noise(198, 1.3, hi=0.24) - 0.5) * 0.03
    ox, oy = XX, YY
    XX, YY = (ox + jw1) % 1, (oy + jw2) % 1
    f1, f2, idx = cells(193, 1225, 0.92)
    XX, YY = ox, oy
    r = np.random.default_rng(194).random((1225, 3))
    stones = (r[idx, 0] > 0.72).astype(float) * ss(f2 - f1, 0.002, 0.01) * ss(0.012 - f1, 0.0, 0.0045)
    cr = cracks(195, 81, 0.0013, 0.015) * (1 - stones) * 0.75
    dry = noise(196, 2.3, hi=0.06)
    base = mix(rgb(122, 98, 72), rgb(156, 130, 96), ss(dry, 0.3, 0.74))
    base = base * (0.74 + 0.32 * clump[..., None] + 0.18 * fine[..., None])
    st_col = mix(rgb(96, 88, 78), rgb(174, 162, 142), r[idx, 1]) * (0.85 + 0.3 * fine[..., None])
    col = mix(base, st_col, stones * 0.9)
    col = mix(col, rgb(58, 46, 34), cr * 0.9)
    h = clump * 0.36 + fine * 0.18 + stones * (0.45 + 0.35 * r[idx, 2]) - cr * 0.65
    rough = np.clip(0.95 - 0.16 * stones, 0.72, 0.98)
    save('wasteland_loam', col, h, rough, nstr=9.0)


def wood_painted_peeling():
    """Доски под краску: светлая облезшая краска, под ней серое дерево; доски по 15 см"""
    boards = 13
    bv = YY * boards
    bid = np.floor(bv).astype(int)
    gap = 1 - ss(np.minimum(bv % 1, 1 - bv % 1), 0.01, 0.035)
    fib = noise(171, 1.6, sx=1.0, sy=0.03)
    offs = np.random.default_rng(172).random(boards)[bid % boards]
    peeln = noise(173, 1.8, sx=1.0, sy=0.25) * 0.6 + noise(174, 2.3, hi=0.08) * 0.4
    peel = ss(peeln + offs * 0.08, 0.66, 0.68)
    wood = rgb(130, 120, 106) * (0.8 + 0.25 * fib[..., None])
    paint = rgb(226, 222, 210) * (0.88 + 0.1 * noise(175, 2.3, hi=0.05)[..., None])
    col = mix(paint, wood, peel)
    col = mix(col, rgb(60, 52, 42), gap * 0.85)
    col = col * (1 - 0.3 * (grime(176, 0.2) + streaks(177, 0.4) * 0.5)[..., None])
    h = -gap * 0.6 - peel * 0.12 + fib * 0.08 * peel
    save('wood_painted_peeling', col, h, 0.72 + 0.2 * peel, nstr=6)


SETS = [silicate_brick, slate_corrugated, corrugated_painted, asphalt_cracked, concrete_panel, plaster_peeling,
        paint_chipped_metal, galvanized_sheet, plywood, tarp_canvas, tile_ceramic, linoleum_worn, roofing_felt,
        gravel_fine, cobblestone, cracked_mud, wasteland_sand, wasteland_loam, wood_painted_peeling]

if __name__ == '__main__':
    want = set(sys.argv[1:])
    for s in SETS:
        if not want or s.__name__ in want:
            s()
