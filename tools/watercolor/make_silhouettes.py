"""花の絵（6段階）から、✓前に見せる水彩風シルエットを作る。

使い方（リポジトリの一番上のフォルダで）:
    python tools/watercolor/make_silhouettes.py alstroemeria
入力:  assets/flowers/<花>/<段階>.webp（600x600 透過）
出力:  assets/flowers/<花>/silhouette/<段階>.webp（同じ名前・同じ大きさ）

しくみ:
1. 絵の透明度（アルファ）だけを取り出し、少し太らせてぼかす → 細かい線が消えて「形」だけになる
2. しきい値をノイズで揺らして切り抜く → ふちが水彩のように不ぞろいになる
3. ふちを少し濃く・中を薄くムラありで塗る → 絵の具がふちにたまる感じ
段階ごとに乱数の種を固定しているので、何度実行しても同じ画像になる。
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

STAGES = ["1_seed", "2_sprout", "3_leaf", "4_bud", "5_swollen_bud", "6_flower"]
C1, C2 = (126, 150, 96), (160, 176, 128)  # 灰緑の2色を混ぜる


def noise(rng, h, w, cells):
    gh, gw = max(2, int(h / cells)), max(2, int(w / cells))
    g = rng.random((gh, gw)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, np.float32) / 255.0


def fbm(rng, h, w, base, octaves=4):
    total, amp, norm, cells = np.zeros((h, w), np.float32), 1.0, 0.0, base
    for _ in range(octaves):
        total += amp * noise(rng, h, w, cells)
        norm += amp
        amp *= 0.5
        cells = max(2, cells / 2)
    return total / norm


def silhouette(src: Image.Image, seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    w, h = src.size
    a = src.getchannel("A").filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3))
    a = np.asarray(a, np.float32) / 255
    t = 0.35 + (fbm(rng, h, w, 40) - 0.5) * 0.35
    body = np.clip((a - t) / 0.12, 0, 1)
    edge = np.asarray(Image.fromarray((body * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
    rim = np.clip(1 - np.abs(edge - 0.5) * 2.2, 0, 1) * body
    density = 0.42 + 0.28 * fbm(rng, h, w, 60)
    gran = 0.85 + 0.3 * noise(rng, h, w, 2.0)
    alpha = np.clip(body * (density + 0.38 * rim) * gran, 0, 1)
    mix = fbm(rng, h, w, 90)[..., None]
    rgb = np.array(C1, np.float32) * (1 - mix) + np.array(C2, np.float32) * mix
    arr = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(arr, "RGBA").filter(ImageFilter.GaussianBlur(1.0))


def main():
    if len(sys.argv) < 2:
        sys.exit("花の名前を指定してください（例: alstroemeria）")
    flower = sys.argv[1]
    src_dir = Path("assets/flowers") / flower
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else src_dir / "silhouette"
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(STAGES):
        p = src_dir / f"{name}.webp"
        if not p.exists():
            print(f"なし（とばす）: {p}")
            continue
        silhouette(Image.open(p).convert("RGBA"), seed=100 + i).save(out_dir / f"{name}.webp", quality=88)
        print(f"作成: {out_dir / (name + '.webp')}")


if __name__ == "__main__":
    main()
