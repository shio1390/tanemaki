// 絵の育ち方の計算（docs/requirements.md「育ち方の計算」のとおり）。
// 絵の段階は保存しない。✓の合計日数から毎回ここで計算する（保存すると記録と食い違うことがあるため）。

export const CYCLE_DAYS = 30; // 1周＝30日で花が咲く

// 段階が始まる「周の中の日数」（前からの決まり）。0〜2＝種、3〜6＝芽、7〜13＝葉、14〜20＝つぼみ、21〜29＝ふくらんだつぼみ、30＝花
export const STAGE_STARTS = [0, 3, 7, 14, 21, 30];

// 芽・葉・つぼみの日数は、この幅の中で周ごとに変わる（2026-12-31 しお決定）。[いちばん短い日数, いちばん長い日数]
// 種は3日のまま。ふくらんだつぼみは残りの日数（4〜14日）になり、花は必ず30日目に咲く
// 例：芽3日・葉8日・つぼみ6日の周 → 3日で芽、6日で葉、14日でつぼみ、20日でふくらんだつぼみ、30日で花
export const STAGE_RANGES = [[3, 5], [5, 9], [5, 9]];

/**
 * その周の、段階が始まる日数。
 * 日数は保存せず、目標の番号（id）と周から毎回同じ値を計算する。
 * なぜ：✓を外してつけ直しても、書き出したファイルを別の端末で読み込んでも、育つ日が変わらないように
 * @param {{ id: string, randomFrom?: number }} [goal] 目標。randomFrom は、日数が変わる決まりを使いはじめる周
 *   （新しい目標は1。前からある目標は、今の絵が変わらないよう次の周から）。ないときは前からの決まり
 */
export function stageStarts(goal, cycle) {
  if (!goal?.randomFrom || cycle < goal.randomFrom) return STAGE_STARTS;
  const starts = [0, STAGE_STARTS[1]];
  STAGE_RANGES.forEach(([min, max], i) => {
    const days = min + (hash(`${goal.id}:${cycle}:${i}`) % (max - min + 1));
    starts.push(starts[starts.length - 1] + days);
  });
  starts.push(CYCLE_DAYS);
  return starts;
}

/** 前からある目標が、日数の変わる決まりを使いはじめる周（合計0日なら1周目から、ほかは次の周から） */
export function randomFromFor(total) {
  return total === 0 ? 1 : growth(total).cycle + 1;
}

// 文字から、ばらばらに見えるけれど毎回同じ数（0以上の整数）を作る（FNV-1a と、最後のかきまぜ）。
// この計算を変えると、育っている途中の絵が変わってしまうので、変えないこと（tests/growth.test.js で見張っている）
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * 合計日数から、周・周の中の日数・段階を出す。
 * @param {number} total ✓した日の合計（0以上の整数）
 * @param {object} [goal] 目標（芽・葉・つぼみの日数が目標と周で変わるため。stageStarts を見る）
 * @returns {{ cycle: number, day: number, stage: number }} stage は 0〜5（0＝種、5＝花）
 */
export function growth(total, goal) {
  if (!Number.isInteger(total) || total < 0) throw new RangeError("合計日数は0以上の整数にしてください");
  // 合計0日はまだ何も✓していない：1周目の0日目（種）
  const cycle = total === 0 ? 1 : Math.floor((total - 1) / CYCLE_DAYS) + 1;
  const day = total === 0 ? 0 : ((total - 1) % CYCLE_DAYS) + 1;
  const starts = stageStarts(goal, cycle);
  let stage = 0;
  for (let i = 0; i < starts.length; i++) if (day >= starts[i]) stage = i;
  return { cycle, day, stage };
}

/**
 * ✓をつけて合計が total 日になったとき、その✓で花が咲いたか（花の段階は周の30日目だけ。30日・60日…）
 * ホームで小さな演出を出すかどうかに使う
 */
export function bloomsAt(total) {
  return total > 0 && growth(total).stage === STAGE_STARTS.length - 1;
}

/**
 * 合計が before 日から after 日に変わったとき、絵が次の段階へ育ったか。育ったら新しい段階（1〜5）、育っていなければ null。
 * ホームやカレンダーで「育つ瞬間」の大きな演出を出すかどうかに使う（js/grow-show.js）。
 * ・✓を外して減ったときは出さない
 * ・花（30日）のあと、次の周の種（31日）に戻るときも出さない（育ったのではないため）
 */
export function grewTo(before, after, goal) {
  if (after <= before) return null;
  const from = growth(before, goal).stage;
  const to = growth(after, goal).stage;
  return to > from ? to : null;
}

/**
 * 合計が total 日のとき、次の✓（＋1日）で次の段階へ育つか。
 * 育つ日は、ホームとカレンダーの✓の輪の色を少し変える（design.md「育つ日の✓」）
 */
export function growsOnNextCheck(total, goal) {
  return grewTo(total, total + 1, goal) !== null;
}
