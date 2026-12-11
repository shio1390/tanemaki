# 水彩の素材を作るプログラム

Python（numpy・Pillow）で、水彩風の枠とにじみを透過 WebP として作る。乱数の種を固定しているので、同じ順番で実行すれば同じ画像になる。

| ファイル | 作るもの |
|---|---|
| make_textures.py | tile_frame / tile_frame_light / row_frame / wash_circle / wash_ring（ホーム用）。ほかのプログラムが読み込む共通の関数もここにある |
| make_pill.py | wash_pill（「種をまく」ボタン） |
| make_calm.py | soft_rect（「書き出す」ボタンの中）。同時にできる calm_frame は古い版なので使わない |
| make_silhouettes.py | 花の絵（6段階）から、✓前に見せる水彩風シルエット。リポジトリの一番上で `python tools/watercolor/make_silhouettes.py gerbera` のように花の名前をつけて実行し、`assets/flowers/<花>/silhouette/` に出力する。ほかのプログラムは読み込まない |
| make_calm_dark.py | calm_frame_dark（選んだ選択肢の濃い枠）。calm_frame.webp の色を濃い緑に寄せ、濃さを上げて作る。リポジトリの一番上で `python tools/watercolor/make_calm_dark.py` |
| make_calm2.py | calm2_frame / calm2_frame_light（ホーム以外の枠。`assets/ui/` では calm_frame / calm_frame_light という名前にしてある） |

実行：このフォルダで `python make_textures.py` のように実行する（ほかの3つは make_textures.py を読み込むので、同じフォルダで実行すること）。画像は実行したフォルダに出力される。
