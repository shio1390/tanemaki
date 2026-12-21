"""花壇用に、花の絵（6_flower.webp）を「葉」と「花」の2枚に分ける（2026-12-21 しお決定：自動で分け、気になる花はしおが直す）。

なぜ分けるか：花壇では花を少し重ねてぎっちり並べるので、1枚の絵のままだと、あとに植えた花の葉が前の花を隠してしまう。
葉を全部下に、花を全部上に重ねれば、どの花も葉に隠れない。

分け方（色で決める）：
  1. 花の色（赤・黄・ピンクなど、緑でない色）と、濃い芯・白っぽい花びらを「花の芯」にする
  2. 芯をなめらかにふくらませ、はっきりした緑の部分は葉に戻す
  3. 芯の近くにある、緑でない部分（花びらのふちの黄緑など）を花に足す
  4. 残りは全部「葉」
うまく分かれない花は、しおが手で直した絵に差し替えてよい（このプログラムを回し直すと上書きされるので注意）。

花壇用に、しおが描いた絵があるときは、それを使う（2026-12-21。アルストロメリア・スイートピーは、葉を足して株のように描き直した絵）。
置き場所：tools/garden/sources/<花>.webp（600×600 透過。白い背景は抜いておく）。なければ 6_flower.webp を使う。
絵の中の花の大きさが 6_flower とちがうので、js/flowers.js の gardenSize で花1輪の大きさを合わせること。

使い方（リポジトリのフォルダで）：
  python tools/garden/split_layers.py            … 全部の花
  python tools/garden/split_layers.py sunflower  … 1つの花だけ
できるもの：assets/flowers/<花>/garden/leaf.webp・flower.webp（400×400 透過。花壇では最大140pt ほどで出すので 400px で足りる）
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
FLOWERS_DIR = ROOT / "assets" / "flowers"
SIZE = 400

SOURCES_DIR = Path(__file__).resolve().parent / "sources"  # しおが描いた花壇用の絵


def mask_image(mask):
    return Image.fromarray((mask * 255).astype("uint8"))


def split(img):
    """RGBA の絵を（葉, 花）の2枚に分ける"""
    a = np.array(img)
    hsv = np.array(img.convert("RGB").convert("HSV")).astype(int)
    h = hsv[..., 0] * 360 / 255
    s = hsv[..., 1]
    v = hsv[..., 2]
    visible = a[..., 3] > 20
    leafish = (h >= 62) & (h <= 180) & (s >= 35)  # 黄緑〜緑
    # 1. 花の芯：緑でない色・濃い芯・白っぽい花びら
    core = visible & ~leafish & ((((h < 54) | (h > 230)) & (s >= 45)) | (v < 120) | (s < 40))
    # 2. 小さな点を消してから、ふくらませて大きなかたまりにする
    m = mask_image(core).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MaxFilter(5))
    m = m.filter(ImageFilter.GaussianBlur(6)).point(lambda x: 255 if x > 110 else 0)
    flower = (np.array(m) > 0) & ~(leafish & (s >= 70))
    flower = np.array(mask_image(flower).filter(ImageFilter.MedianFilter(5))) > 127
    # 3. 芯の近くの「はっきり緑ではない」部分を花に足す（ひまわりの花びらの先など）
    leaf_strong = (h >= 68) & (h <= 180) & (s >= 40)
    near = np.array(mask_image(flower).filter(ImageFilter.MaxFilter(31))) > 0
    flower = flower | (visible & ~leaf_strong & near)
    flower = np.array(mask_image(flower).filter(ImageFilter.MedianFilter(5))) > 127
    leaf_a = a.copy()
    leaf_a[..., 3] = np.where(flower, 0, a[..., 3])
    flower_a = a.copy()
    flower_a[..., 3] = np.where(flower, a[..., 3], 0)
    return Image.fromarray(leaf_a), Image.fromarray(flower_a)


def trim(img):
    """絵の外がわのふちの白っぽいにじみを少しけずる（濃い色の花壇に置いたとき、ふちが白く浮かないように）。
    葉と花に分ける前の絵でけずる（分けたあとでけずると、葉と花のさかい目にすき間ができるため）"""
    r, g, b, a = img.split()
    a = a.filter(ImageFilter.MinFilter(5))
    return Image.merge("RGBA", (r, g, b, a))


def main():
    names = sys.argv[1:] or sorted(p.name for p in FLOWERS_DIR.iterdir() if (p / "6_flower.webp").exists())
    for name in names:
        own = SOURCES_DIR / f"{name}.webp"
        src = own if own.exists() else FLOWERS_DIR / name / "6_flower.webp"
        if not src.exists():
            print(f"{name}: 6_flower.webp がありません")
            continue
        leaf, flower = split(trim(Image.open(src).convert("RGBA")))
        out = FLOWERS_DIR / name / "garden"
        out.mkdir(exist_ok=True)
        leaf.resize((SIZE, SIZE), Image.LANCZOS).save(out / "leaf.webp", "WEBP", quality=88, method=6)
        flower.resize((SIZE, SIZE), Image.LANCZOS).save(out / "flower.webp", "WEBP", quality=88, method=6)
        print(f"{name}: garden/leaf.webp・flower.webp（{'花壇用の絵' if own.exists() else '6_flower'} から）")


if __name__ == "__main__":
    main()
