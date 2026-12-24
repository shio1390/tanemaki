# カレンダーと7日の行に出す「スタンプ」の小さな絵を作る。
# 元：assets/flowers/<花>/silhouette/<段階>.webp（600×600、絵は真ん中に小さく描かれている）
# 先：assets/flowers/<花>/stamp/<段階>.webp（96×96）
#
# なぜ別の小さな絵にするか：
#   600×600 のままだと、種の絵は 600 のうち 80px ほどしかなく、30pt のスタンプでは点になってしまう。
#   絵のある部分だけを正方形に切り出して、スタンプいっぱいに見えるようにする。
#   96px にするのは、30pt × iPhone の画面の細かさ（3倍）＝ 90px より少し大きくして、ぼやけないようにするため。
#
# 色：花ごとの色（STAMP_COLORS）に塗りかえる。✓前のシルエット（灰緑）と同じ色だと見分けにくいため。
#
# 使い方（リポジトリのいちばん上のフォルダで。numpy と Pillow が要る）：python tools/stamps/make_stamps.py
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FLOWERS = ["alstroemeria", "gerbera", "sweetpea", "sunflower", "lisianthus"]
STAGES = ["1_seed", "2_sprout", "3_leaf", "4_bud", "5_swollen_bud", "6_flower"]
SIZE = 96
PAD = 0.06  # 切り出すとき、絵のまわりに残す余白（一辺の 6%）
# 段階ごとの大きさ（スタンプの一辺に対する割合）。花がいちばん大きく、種に向かって段々小さくする。
# 種も「押した」と分かるよう 6割（30pt のスタンプで 18pt ほど）より小さくはしない（2026-12-11 しお決定）
SCALE = {"1_seed": 0.6, "2_sprout": 0.68, "3_leaf": 0.78, "4_bud": 0.86, "5_swollen_bud": 0.93, "6_flower": 1.0}
# 花ごとの例外。丸い形の種・芽は、同じ割合でも大きく見えるので少し小さくする（2026-12-11 しお決定）
SCALE_BY_FLOWER = {
    ("alstroemeria", "1_seed"): 0.48,
    ("alstroemeria", "2_sprout"): 0.56,
    ("sweetpea", "1_seed"): 0.48,
}

# スタンプの色。✓前の灰緑のシルエットと見分けがつくよう、花ごとの色に塗りかえる（2026-12-11 しお決定）。
# 暗い色・明るい色の2つを用意し、元のシルエットの濃淡（水彩のにじみ）に合わせて混ぜる。花を増やしたら、ここに1行足す
STAMP_COLORS = {
    "alstroemeria": ((196, 132, 20), (232, 180, 60)),  # 黄
    "gerbera": ((178, 62, 48), (218, 110, 90)),        # 赤
    "sweetpea": ((172, 72, 108), (214, 128, 156)),     # ピンク
    "sunflower": ((214, 150, 0), (250, 204, 40)),      # ひまわりの黄（アルストロメリアの山吹より明るい黄）
    "lisianthus": ((112, 72, 156), (168, 130, 204)),   # トルコギキョウの紫
}


def recolor(im, colors):
    """透明度はそのまま、色だけを2色の間で塗りかえる（元の濃い所→暗い色、薄い所→明るい色）"""
    arr = np.asarray(im, dtype=np.float32)
    lum, alpha = arr[..., :3].mean(-1), arr[..., 3]
    seen = alpha > 8
    lo, hi = (np.percentile(lum[seen], 5), np.percentile(lum[seen], 95)) if seen.any() else (0, 1)
    t = np.clip((lum - lo) / max(hi - lo, 1), 0, 1)[..., None]
    dark, light = (np.array(c, np.float32) for c in colors)
    rgb = dark * (1 - t) + light * t
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA")


for flower in FLOWERS:
    out_dir = ROOT / "assets" / "flowers" / flower / "stamp"
    out_dir.mkdir(exist_ok=True)
    for stage in STAGES:
        src = Image.open(ROOT / "assets" / "flowers" / flower / "silhouette" / f"{stage}.webp").convert("RGBA")
        # 透明でない部分（少しでも色がある部分）の範囲
        box = src.split()[3].point(lambda a: 255 if a > 8 else 0).getbbox()
        left, top, right, bottom = box
        side = max(right - left, bottom - top)
        side = int(side * (1 + PAD * 2))
        cx, cy = (left + right) / 2, (top + bottom) / 2
        crop = (int(cx - side / 2), int(cy - side / 2), int(cx - side / 2) + side, int(cy - side / 2) + side)
        square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        square.paste(src.crop(crop), (0, 0))  # 外にはみ出した分は透明のまま
        inner = round(SIZE * SCALE_BY_FLOWER.get((flower, stage), SCALE[stage]))
        canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        offset = (SIZE - inner) // 2
        canvas.paste(square.resize((inner, inner), Image.LANCZOS), (offset, offset))  # 真ん中に置く
        canvas = recolor(canvas, STAMP_COLORS[flower])
        canvas.save(out_dir / f"{stage}.webp", "WEBP", quality=90, method=6)
        print(flower, stage, "元の範囲", box, "→", inner, "/", SIZE, "px")
