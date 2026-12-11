"""calm_frame_dark.webp をつくる（選んだ選択肢の、濃い水彩の枠）。

assets/ui/calm_frame.webp の揺らぎ（形とムラ）はそのままに、色を濃い緑へ寄せ、濃さ（不透明度）を上げる。
新しい線を足すのではなく、同じ筆あとを濃くするので、ほかの枠と並べても違和感が出にくい。

使い方：リポジトリの一番上で
    python tools/watercolor/make_calm_dark.py
（乱数は使わないので、何度実行しても同じ画像になる）
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets/ui/calm_frame.webp"
OUT = ROOT / "assets/ui/calm_frame_dark.webp"

DARK_GREEN = np.array([79, 107, 69], dtype=float)  # #4F6B45（design.md の「緑」）
COLOR_MIX = 0.75  # 色をどれだけ濃い緑に寄せるか（0〜1）
ALPHA_GAIN = 1.9  # 濃さを何倍にするか


def main():
    a = np.array(Image.open(SRC).convert("RGBA")).astype(float)
    rgb, alpha = a[..., :3], a[..., 3:]
    rgb = rgb * (1 - COLOR_MIX) + DARK_GREEN * COLOR_MIX
    alpha = np.clip(alpha * ALPHA_GAIN, 0, 255)
    out = np.concatenate([rgb, alpha], axis=-1).round().astype(np.uint8)
    Image.fromarray(out, "RGBA").save(OUT, "WEBP", quality=90, method=6)
    print(f"saved {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
