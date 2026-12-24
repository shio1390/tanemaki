// 花の種類と、絵のファイルの場所。
// 花の名前は図鑑の中だけで出す約束なので、ほかの画面には「1つ目の種」のように出す。
// name：図鑑でだけ出す花の名前。
// zukanZoom：図鑑の花のページで、種・芽の小さな絵を何倍に大きくして出すか（[種, 芽]）。
//   絵は600pxの枠の中にそれぞれの大きさで描いてあるので、そのまま並べると種と芽が点のように小さい。
//   スタンプと同じ比率（種60%・芽68%・葉78%。make_stamps.py の SCALE）に合わせて
//   「葉の大きさ × 種の割合 ÷ 葉の割合 ÷ 種の実際の大きさ」で決めた（2026-12-11 しお決定。アルストロメリアとスイートピーの種は、しおの指示で少し小さく）。
//   例：ガーベラ 種 = 58% × 0.60 ÷ 0.78 ÷ 19% ≒ 2.34 倍
// gardenSize：花壇での絵の大きさ（pt。幅 360pt の花壇のとき。1回目に植えた花の大きさ）。
//   実際の花の大きさの比率に近づける（2026-12-21 しお：ひまわりは大きく、アルストロメリアは小さめ。ほかの花も実際の大きさの違いに近く）。
//   決め方：絵の中の「花1輪」が、実際の花の直径（目安：スイートピー3〜4cm・アルストロメリア5cm・トルコギキョウ6〜8cm・ガーベラ10cm・ひまわり20cm）の差に近く見えるように。
//   ただし差をそのままにすると小さい花が見えなくなるので、差は少しちぢめる（ひまわりの花1輪は、スイートピーの約3.5倍）。
//   絵ごとに花1輪の占める割合がちがう（スイートピーは小さな花がいくつも、ひまわりは大きな1輪）ので、絵の大きさの比と花の大きさの比は同じではない。
//   アルストロメリアとスイートピーは、しおが花壇用に描き直した絵（tools/garden/sources/）を使う。絵の中の花の大きさがちがうので、
//   花1輪の見た目が前と同じ（約37pt）になるように合わせた
// hanakotoba：図鑑の花のページで、名前の下に出す花言葉（2つ）。花言葉は決まった1つの正解がないので、
//   公的機関のページに載っているものから、前向きなものを選んだ（出典は docs/design.md の「花言葉」）。
export const FLOWERS = [
  { key: "alstroemeria", label: "1つ目の種", name: "アルストロメリア", seedPick: "assets/flowers/alstroemeria/seed_pick.webp", ready: true, zukanZoom: [2.3, 1.8], gardenSize: 50, hanakotoba: ["持続", "未来への憧れ"] },
  { key: "gerbera", label: "2つ目の種", name: "ガーベラ", seedPick: "assets/flowers/gerbera/seed_pick.webp", ready: true, zukanZoom: [2.34, 1.44], gardenSize: 110, hanakotoba: ["希望", "常に前進"] },
  { key: "sweetpea", label: "3つ目の種", name: "スイートピー", seedPick: "assets/flowers/sweetpea/seed_pick.webp", ready: true, zukanZoom: [1.9, 1.45], gardenSize: 83, hanakotoba: ["門出", "優しい思い出"] },
  { key: "sunflower", label: "4つ目の種", name: "ひまわり", seedPick: "assets/flowers/sunflower/seed_pick.webp", ready: true, zukanZoom: [2.3, 1.44], gardenSize: 120, hanakotoba: ["あこがれ", "あなただけを見つめる"] },
  { key: "lisianthus", label: "5つ目の種", name: "トルコギキョウ", seedPick: "assets/flowers/lisianthus/seed_pick.webp", ready: true, zukanZoom: [1.7, 1.2], gardenSize: 90, hanakotoba: ["優美", "すがすがしい美しさ"] },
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

/**
 * 花壇の絵（花を「葉」と「花」の2枚に分けたもの。tools/garden/split_layers.py で作る）。
 * 花壇では葉を全部下に、花を全部上に重ねる（あとに植えた花の葉が、前の花を隠さないように）
 * @param {"leaf"|"flower"} layer
 */
export function gardenImage(flowerKey, layer) {
  return `assets/flowers/${flowerKey}/garden/${layer}.webp`;
}
