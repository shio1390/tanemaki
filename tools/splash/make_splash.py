"""起動の画面（index.html の #splash）の材料を作る。

1. ロゴ：icons/icon-512.png の余白を切り落とし、横360px の assets/ui/logo.webp にする（画面では幅102pt。iPhone の3倍の細かさより少し大きめ）
2. 題字：「たねまき手帳」を Zen Maru Gothic（太字）の形のまま SVG の線にして、画面に書き出す
   → index.html の #splash の <path d="..."> に貼る。
   なぜ字のまま置かないか：書体は1つ約1.6MB あり、読み込みが終わるまで別の書体で出てしまうため

使い方（リポジトリのフォルダで）：
  pip install pillow fonttools brotli
  python tools/splash/make_splash.py
"""
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops

TITLE = "たねまき手帳"
LETTER_GAP = 60  # 字と字のあいだ（1文字の幅＝1000）
LOGO_W = 360


def make_logo():
    icon = Image.open("icons/icon-512.png").convert("RGB")
    paper = Image.new("RGB", icon.size, icon.getpixel((2, 2)))
    # 紙の色との差が大きいところほど濃く残し、紙の部分は透明にする（四角い跡が見えないように）
    r, g, b = ImageChops.difference(icon, paper).split()
    diff = ImageChops.lighter(ImageChops.lighter(r, g), b)
    icon.putalpha(diff.point(lambda v: min(255, max(0, (v - 6) * 6))))
    logo = icon.crop(diff.point(lambda v: 255 if v > 12 else 0).getbbox())
    logo = logo.resize((LOGO_W, round(logo.height * LOGO_W / logo.width)), Image.LANCZOS)
    logo.save("assets/ui/logo.webp", quality=90, method=6)
    print("assets/ui/logo.webp", logo.size)


def title_path():
    font = TTFont("fonts/ZenMaruGothic-Bold.woff2")
    glyphs, names = font.getGlyphSet(), font.getBestCmap()
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    x = 0
    for ch in TITLE:
        name = names[ord(ch)]
        glyphs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, 880)))  # 書体は上向きが＋、SVG は下向きが＋
        x += glyphs[name].width + LETTER_GAP
    return f'viewBox="0 0 {x - LETTER_GAP} 1000"', pen.getCommands()


if __name__ == "__main__":
    make_logo()
    view_box, d = title_path()
    print(view_box)
    print(d)
