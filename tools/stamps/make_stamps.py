# カレンダーと7日の行に出す「スタンプ」の小さな絵を作る。
# 元：assets/flowers/<花>/silhouette/<段階>.webp（600×600、絵は真ん中に小さく描かれている）
# 先：assets/flowers/<花>/stamp/<段階>.webp（96×96）
#
# なぜ別の小さな絵にするか：
#   600×600 のままだと、種の絵は 600 のうち 80px ほどしかなく、30pt のスタンプでは点になってしまう。
#   絵のある部分だけを正方形に切り出して、スタンプいっぱいに見えるようにする。
#   96px にするのは、30pt × iPhone の画面の細かさ（3倍）＝ 90px より少し大きくして、ぼやけないようにするため。
#
# 使い方（リポジトリのいちばん上のフォルダで）：python tools/stamps/make_stamps.py
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FLOWERS = ["alstroemeria", "gerbera", "sweetpea"]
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
        canvas.save(out_dir / f"{stage}.webp", "WEBP", quality=90, method=6)
        print(flower, stage, "元の範囲", box, "→", inner, "/", SIZE, "px")
