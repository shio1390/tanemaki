"""
花壇の「レンガの枠」と「ウッドチップ」を、しおの元絵から作る（2026-12-24）。

使い方（元絵は手元で保管。リポジトリには入れない）：
  pip install pillow numpy scipy
  python tools/garden/make_bed.py <レンガ枠の元絵.png> <ウッドチップの元絵.png>
できるもの：
  assets/ui/brick_frame.webp … 9分割（border-image）で使う枠。上下はレンガ16個、左右は5個ぶん（くり返して長くする）。角もレンガ1個
  assets/ui/wood_chips.webp  … すき間なく敷きつめられる正方形

なぜ加工するか：
  ・レンガのまわりに残った紙の白いふちは、濃い土の上で目立つので消す
  ・手描きのゆがみをゆるやかにまっすぐにして、くり返したときのつなぎ目のずれをなくす
  ・チップはそのまま並べると端にまっすぐな継ぎ目が見えるので、小さく切って、似た色のところでつなぎ合わせる
下の数字（レンガの目地の位置など）は 2026-12-24 の元絵（2082×3014・1024×1024）に合わせてある。描き直したら測り直す。
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

OUT = Path(__file__).resolve().parents[2] / "assets" / "ui"
BRICK = 72     # できあがりのレンガ1個（px）。画面では約21pt なので、iPhone の3倍の細かさでも足りる
HALF = 92      # 元絵のレンガの太さの半分（px）
COLS = 16      # 上下のレンガの数（js/garden.js の GARDEN_BRICK と合わせる）
ROWS = 5       # 左右の1くり返しのレンガの数
CHIP_OUT = 640 # チップの絵の大きさ（px）
SATURATION = 0.7 # 彩度（1＝元絵のまま）。花より枠と土が目立たないように落とす（2026-12-24 しお）


def calm(rgb):
    """彩度を落とす（明るさはそのまま）"""
    gray = (rgb * [0.299, 0.587, 0.114]).sum(-1, keepdims=True)
    return gray + (rgb - gray) * SATURATION


# ---- レンガ ----
def cut_paper(path):
    """紙の白いふちと、離れた小さな点を透明にする"""
    a = np.array(Image.open(path).convert("RGBA"))
    rgb, alpha = a[..., :3].astype(int), a[..., 3]
    clear = alpha < 128
    low = rgb.min(2)
    pale = clear | ((low > 135) & (rgb.max(2) - low < 60))
    # 透明なところとつながっている白っぽい所だけを消す（レンガの中の明るい筆あとは残る）
    lab, _ = nd.label(pale)
    ids = np.unique(lab[clear])
    solid = nd.binary_opening(~np.isin(lab, ids[ids > 0]), iterations=2)
    lab, n = nd.label(solid)
    solid = lab == np.argmax(nd.sum(solid, lab, range(1, n + 1))) + 1
    solid = nd.binary_erosion(nd.binary_closing(solid, iterations=2))
    mask = np.array(Image.fromarray((solid * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1)))
    a[..., 3] = np.minimum(mask, alpha)
    a = a.astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255  # 縮めたときに、消したふちの色がにじまないように
    return a


def straight(a, start, end, lo, hi):
    """縦の辺を start〜end で切り出し、まっすぐにする（lo〜hi は辺がある横の範囲）"""
    solid = a[start:end, lo:hi, 3] > 128
    mid = np.array([(np.flatnonzero(r)[0] + np.flatnonzero(r)[-1]) / 2 for r in solid]) + lo
    mid = nd.gaussian_filter1d(mid, 45, mode="nearest")
    xs = np.arange(a.shape[1])
    return np.stack([np.stack([np.interp(m - HALF + np.arange(2 * HALF), xs, row[:, c]) for c in range(4)], -1)
                     for m, row in zip(mid, a[start:end])])


def picture(p, w, h):
    p = p.copy()
    p[..., :3] = calm(p[..., :3] / (np.maximum(p[..., 3:], 1) / 255))
    im = Image.fromarray(p.round().clip(0, 255).astype("uint8"), "RGBA")
    return im.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")


def brick_frame(path):
    a = cut_paper(path)
    t = a.transpose(1, 0, 2)  # 横の辺は、縦にして同じ計算をする
    # 上下は9個しかないので、同じ辺から7個ぶんを足して16個にする
    top = [straight(t, 318, 1745, 0, 455), straight(t, 318, 1427, 0, 455)]
    bottom = [straight(t, 340, 1772, 2495, t.shape[1]), straight(t, 340, 1450, 2495, t.shape[1])]
    left = straight(a, 1103, 1888, 0, 480)
    right = straight(a, 1079, 1864, 1600, a.shape[1])
    f = Image.new("RGBA", ((COLS + 2) * BRICK, (ROWS + 2) * BRICK))
    far_x, far_y = (COLS + 1) * BRICK, (ROWS + 1) * BRICK
    for y, (nine, seven) in ((0, top), (far_y, bottom)):
        f.paste(picture(nine.transpose(1, 0, 2), 9 * BRICK, BRICK), (BRICK, y))
        f.paste(picture(seven.transpose(1, 0, 2), 7 * BRICK, BRICK), (10 * BRICK, y))
    f.paste(picture(left, BRICK, ROWS * BRICK), (0, BRICK))
    f.paste(picture(right, BRICK, ROWS * BRICK), (far_x, BRICK))
    for (x0, x1, y0, y1), at in (((140, 318, 268, 452), (0, 0)), ((1735, 1913, 262, 440), (far_x, 0)),
                                 ((166, 342, 2496, 2684), (0, far_y)), ((1768, 1948, 2492, 2672), (far_x, far_y))):
        f.paste(picture(a[y0:y1, x0:x1], BRICK, BRICK), at)
    return f


# ---- ウッドチップ ----
def join(a, b, o):
    """a の右はしと b の左はしを o px 重ね、色のちがいがいちばん小さい線でつなぐ"""
    p, q = a[:, -o:].astype(float), b[:, :o].astype(float)
    cost = ((p - q) ** 2).sum(2)
    for i in range(1, len(cost)):
        cost[i] += nd.minimum_filter1d(cost[i - 1], 3, mode="nearest")
    path = np.zeros(len(cost), int)
    path[-1] = cost[-1].argmin()
    for i in range(len(cost) - 2, -1, -1):
        lo = max(0, path[i + 1] - 1)
        path[i] = lo + cost[i, lo:path[i + 1] + 2].argmin()
    k = np.clip((np.arange(o)[None] - path[:, None]) / 3 + 0.5, 0, 1)[..., None]
    return np.concatenate([a[:, :-o], (p * (1 - k) + q * k).astype("uint8"), b[:, o:]], 1)


def wrap(a, o):
    """右はしと左はしがつながるようにする（横にくり返しても継ぎ目が見えない）"""
    end = join(a[:, -o:], a[:, :o], o)
    return np.concatenate([end, a[:, o:-o]], 1)


def wood_chips(path, n=3, size=380, o=70):
    src = np.array(Image.open(path).convert("RGB"))[2:611, 3:460]  # まっすぐな継ぎ目が入っていない部分
    rng = np.random.default_rng(3)  # 毎回同じ並びになるように
    rows = []
    for _ in range(n):
        row = None
        for _ in range(n):
            y, x = rng.integers(0, src.shape[0] - size), rng.integers(0, src.shape[1] - size)
            patch = src[y:y + size, x:x + size]
            patch = patch[::rng.choice([1, -1]), ::rng.choice([1, -1])]  # 裏返して、くり返しを目立たなくする
            row = patch if row is None else join(row, patch, o)
        rows.append(wrap(row, o).transpose(1, 0, 2))
    tile = rows[0]
    for r in rows[1:]:
        tile = join(tile, r, o)
    tile = wrap(tile, o).transpose(1, 0, 2).astype(float)
    # 濃くする（2026-12-24 しお決定）。明暗の差も少しおさえ、花が見えやすいように
    mean = tile.mean((0, 1))
    tile = (mean + (tile - mean) * 0.62) * 0.60 * np.array([1.06, 0.97, 0.88])
    tile = calm(tile)
    return Image.fromarray(tile.clip(0, 255).astype("uint8")).resize((CHIP_OUT, CHIP_OUT), Image.LANCZOS)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    brick_frame(sys.argv[1]).save(OUT / "brick_frame.webp", quality=88, method=6)
    wood_chips(sys.argv[2]).save(OUT / "wood_chips.webp", quality=80, method=6)
