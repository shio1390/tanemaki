// 花の種類と、絵のファイルの場所。
// 花の名前は図鑑の中だけで出す約束なので、ほかの画面には「1つ目の種」のように出す。
// name：図鑑でだけ出す花の名前。
// zukanZoom：図鑑の花のページで、種・芽の小さな絵を何倍に大きくして出すか（[種, 芽]）。
//   絵は600pxの枠の中にそれぞれの大きさで描いてあるので、そのまま並べると種と芽が点のように小さい。
//   スタンプと同じ比率（種60%・芽68%・葉78%。make_stamps.py の SCALE）に合わせて
//   「葉の大きさ × 種の割合 ÷ 葉の割合 ÷ 種の実際の大きさ」で決めた（2026-12-11 しお決定。アルストロメリアとスイートピーの種は、しおの指示で少し小さく）。
//   例：ガーベラ 種 = 58% × 0.60 ÷ 0.78 ÷ 19% ≒ 2.34 倍
export const FLOWERS = [
  { key: "alstroemeria", label: "1つ目の種", name: "アルストロメリア", seedPick: "assets/flowers/alstroemeria/seed_pick.webp", ready: true, zukanZoom: [2.3, 1.8] },
  { key: "gerbera", label: "2つ目の種", name: "ガーベラ", seedPick: "assets/flowers/gerbera/seed_pick.webp", ready: true, zukanZoom: [2.34, 1.44] },
  { key: "sweetpea", label: "3つ目の種", name: "スイートピー", seedPick: "assets/flowers/sweetpea/seed_pick.webp", ready: true, zukanZoom: [1.9, 1.45] },
  { key: "sunflower", label: "4つ目の種", name: "ひまわり", seedPick: "assets/flowers/sunflower/seed_pick.webp", ready: true, zukanZoom: [2.3, 1.44] },
];

// 段階のファイル名（docs/design.md のとおり）
export const STAGES = [
  { file: "1_seed", name: "種" },
  { file: "2_sprout", name: "芽" },
  { file: "3_leaf", name: "葉" },
  { file: "4_bud", name: "つぼみ" },
  { file: "5_swollen_bud", name: "ふくらんだつぼみ" },
  { file: "6_flower", name: "花" },
];

/**
 * 絵のファイルの場所。
 * @param {string} flowerKey 花の key
 * @param {number} stageIndex 0〜5（0＝種）
 * @param {boolean} silhouette true なら ✓前の水彩シルエット
 */
export function stageImage(flowerKey, stageIndex, silhouette) {
  const stage = STAGES[stageIndex];
  const dir = silhouette ? `assets/flowers/${flowerKey}/silhouette` : `assets/flowers/${flowerKey}`;
  return `${dir}/${stage.file}.webp`;
}

/** key の花。見つからなければ null（図鑑のように「ない花」を見分けたいとき） */
export function flowerByKey(key) {
  return FLOWERS.find((f) => f.key === key) ?? null;
}

/** key の花。見つからなければ最初の花（画面に何かしら出したいとき） */
export function findFlower(key) {
  return flowerByKey(key) ?? FLOWERS[0];
}
