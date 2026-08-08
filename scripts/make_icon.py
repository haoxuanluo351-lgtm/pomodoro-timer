"""生成应用图标 assets/icon.png（纯标准库，256x256，4x 超采样抗锯齿）。

用法: python scripts/make_icon.py
"""
import zlib
import struct
import os

SIZE = 256
SS = 4            # 超采样倍数
W = H = SIZE * SS
CX, CY = SIZE * 4, SIZE * 4.32   # 番茄圆心（超采样坐标）

def tomato_circle(px, py):
    """番茄主体：红色圆形，带轻微明暗。返回 0~1 的覆盖率和颜色分量。"""
    dx, dy = px - CX, py - CY
    d = (dx * dx + dy * dy) ** 0.5
    r = SIZE * 3.2
    cov = max(0.0, min(1.0, r - d))  # 1px 边缘过渡
    if cov <= 0:
        return 0.0, (0, 0, 0)
    shade = 1.0 - (d / r) * 0.22      # 中心亮、边缘略暗的球体感
    # 右下角加一点点暗部
    if dx > 0 and dy > 0:
        shade *= 1.0 - min(1.0, (dx + dy) / (2 * r)) * 0.15
    return cov, (216, 66, 60)

def tomato_leaf(px, py):
    """顶部的叶子：绿色椭圆 + 一点柄。"""
    # 柄：竖直的小矩形（带圆角近似）
    sx = (px - CX + SIZE * 0.18) / (SIZE * 0.42)
    sy = (py - (CY - SIZE * 3.05)) / (SIZE * 0.5)
    stem_cov = max(0.0, 1.0 - max(abs(sx), abs(sy)))
    # 叶子：中心偏左下的横向椭圆
    lx = (px - (CX - SIZE * 0.35)) / (SIZE * 2.6)
    ly = (py - (CY - SIZE * 2.6)) / (SIZE * 1.15)
    leaf_cov = max(0.0, 1.0 - (lx * lx + ly * ly) ** 0.5)
    cov = max(stem_cov, leaf_cov)
    if cov <= 0:
        return 0.0, (0, 0, 0)
    return cov, (94, 170, 84)

def highlight(px, py):
    """左上角的白色高光。"""
    hx = (px - (CX - SIZE * 1.7)) / (SIZE * 1.05)
    hy = (py - (CY - SIZE * 1.6)) / (SIZE * 0.85)
    cov = max(0.0, 1.0 - (hx * hx + hy * hy) ** 0.5)
    if cov <= 0:
        return 0.0, (0, 0, 0)
    return cov * 0.55, (255, 235, 228)

def sample(px, py):
    """逐像素采样，alpha 合成。"""
    r = g = b = a = 0.0
    for cov, (cr, cg, cb) in (tomato_circle(px, py), tomato_leaf(px, py), highlight(px, py)):
        if cov <= 0:
            continue
        a2 = cov
        r = cr * a2 + r * (1 - a2)
        g = cg * a2 + g * (1 - a2)
        b = cb * a2 + b * (1 - a2)
        a = a2 + a * (1 - a2)
    return int(r), int(g), int(b), int(a * 255)

# 逐块渲染 + 4x4 平均下采样
px = bytearray()
for oy in range(SIZE):
    px.append(0)  # PNG filter byte
    for ox in range(SIZE):
        rs = gs = bs = as_ = 0
        for sy in range(SS):
            for sx in range(SS):
                r, g, b, a = sample(ox * SS + sx, oy * SS + sy)
                rs += r * a; gs += g * a; bs += b * a; as_ += a
        if as_ == 0:
            px += b'\x00\x00\x00\x00'
        else:
            px += bytes((rs // as_, gs // as_, bs // as_, as_ // (SS * SS)))

def png_chunk(tag, data):
    c = struct.pack('>I', len(data)) + tag + data
    return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

raw = b'\x89PNG\r\n\x1a\n'
raw += png_chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
raw += png_chunk(b'IDAT', zlib.compress(bytes(px), 9))
raw += png_chunk(b'IEND', b'')

out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'icon.png')
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'wb') as f:
    f.write(raw)
print('wrote', out, os.path.getsize(out), 'bytes')
