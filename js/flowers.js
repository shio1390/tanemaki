// 花の種類と、絵のファイルの場所。
// 花の名前は図鑑（v0.3）まで画面に出さない約束なので、画面には「1つ目の種」のように出す。
export const FLOWERS = [
  { key: "alstroemeria", label: "1つ目の種", seedPick: "assets/flowers/alstroemeria/seed_pick.webp", ready: true },
  { key: "gerbera", label: "2つ目の種", seedPick: "assets/flowers/gerbera/seed_pick.webp", ready: true },
  { key: "sweetpea", label: "3つ目の種", seedPick: "assets/flowers/sweetpea/seed_pick.webp", ready: true },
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

export function findFlower(key) {
  return FLOWERS.find((f) => f.key === key) ?? FLOWERS[0];
}
