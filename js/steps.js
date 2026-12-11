// 「挑戦する」目標のステップの計算（docs/requirements.md「目標タイプ」のとおり）。
// ステップは目標の中に { name, doneOn } を5つ持たせる。doneOn は できた日（YYYY-MM-DD）か、まだなら null。
// 絵の段階＝できたステップの数（0＝種 … 5＝花）。段階そのものは保存せず、ここで毎回数える（毎日つづけると同じ考え方）。
// ここは保存も画面も触らない「計算だけ」の場所にしておく（テストしやすくするため）。

export const GOAL_TYPES = ["daily", "steps"]; // daily＝毎日つづける、steps＝挑戦する
export const STEP_COUNT = 5; // ステップは必ず5つ（種＋5つ＝絵の6段階にそのまま重なる）
export const STEP_NAME_MAX = 30;

/**
 * 入力されたステップの名前を確かめる。問題があれば画面に出す文を返す。問題なければ null
 * @param {unknown} names 名前の配列
 */
export function validateStepNames(names) {
  if (!Array.isArray(names) || names.length !== STEP_COUNT) return `ステップは${STEP_COUNT}つ書いてください`;
  for (let i = 0; i < names.length; i++) {
    const trimmed = typeof names[i] === "string" ? names[i].trim() : "";
    if (trimmed.length === 0) return `${i + 1}つ目のステップを書いてください`;
    if ([...trimmed].length > STEP_NAME_MAX) return `ステップは${STEP_NAME_MAX}文字までです（${i + 1}つ目）`;
  }
  return null;
}

/** 名前から、まだ何もできていないステップを作る（名前は確かめてあること） */
export function makeSteps(names) {
  return names.map((name) => ({ name: name.trim(), doneOn: null }));
}

/** 名前だけ変える。できた日はそのまま残す（名前は確かめてあること） */
export function renameSteps(steps, names) {
  return steps.map((s, i) => ({ name: names[i].trim(), doneOn: s.doneOn }));
}

/**
 * できたステップの数＝絵の段階（0〜5）。upTo を渡すと、その日までにできた数（その日を含む。カレンダーのスタンプ用）
 */
export function stepsDone(steps, upTo = null) {
  return steps.filter((s) => s.doneOn !== null && (upTo === null || s.doneOn <= upTo)).length;
}

/**
 * 1つのステップを「できた」（date を入れる）か「取り消し」（null）にした、新しいステップの配列を返す。
 * 元の配列は変えない（保存に失敗したときに、画面のデータだけ変わってしまうのを防ぐため）
 */
export function withStepDone(steps, index, date) {
  if (!Number.isInteger(index) || index < 0 || index >= steps.length) throw new RangeError("ステップが見つかりません");
  return steps.map((s, i) => (i === index ? { name: s.name, doneOn: date } : { ...s }));
}

/** 次のステップ（並びが一番前の、まだのもの）。全部できていれば null。ホームの「次：〇〇」に使う */
export function nextStep(steps) {
  return steps.find((s) => s.doneOn === null) ?? null;
}

/**
 * できたステップを、できた日の古い順に並べる（同じ日なら並びの順）。図鑑の花のページで、段階の絵の下に出す
 * @returns {{ name: string, doneOn: string, index: number }[]}
 */
export function doneInOrder(steps) {
  return steps
    .map((s, index) => ({ ...s, index }))
    .filter((s) => s.doneOn !== null)
    .sort((a, b) => a.doneOn.localeCompare(b.doneOn) || a.index - b.index);
}
