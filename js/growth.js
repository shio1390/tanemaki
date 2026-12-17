// 絵の育ち方の計算（docs/requirements.md「育ち方の計算」のとおり）。
// 絵の段階は保存しない。✓の合計日数から毎回ここで計算する（保存すると記録と食い違うことがあるため）。

export const CYCLE_DAYS = 30; // 1周＝30日で花が咲く

// 段階が始まる「周の中の日数」。0〜2＝種、3〜6＝芽、7〜13＝葉、14〜20＝つぼみ、21〜29＝ふくらんだつぼみ、30＝花
export const STAGE_STARTS = [0, 3, 7, 14, 21, 30];

/**
 * 合計日数から、周・周の中の日数・段階を出す。
 * @param {number} total ✓した日の合計（0以上の整数）
 * @returns {{ cycle: number, day: number, stage: number, daysToNext: number|null }}
 *   stage は 0〜5（0＝種、5＝花）。daysToNext は次の段階まであと何日（花のときは null）
 */
export function growth(total) {
  if (!Number.isInteger(total) || total < 0) throw new RangeError("合計日数は0以上の整数にしてください");
  // 合計0日はまだ何も✓していない：1周目の0日目（種）
  const cycle = total === 0 ? 1 : Math.floor((total - 1) / CYCLE_DAYS) + 1;
  const day = total === 0 ? 0 : ((total - 1) % CYCLE_DAYS) + 1;
  let stage = 0;
  for (let i = 0; i < STAGE_STARTS.length; i++) if (day >= STAGE_STARTS[i]) stage = i;
  const daysToNext = stage < STAGE_STARTS.length - 1 ? STAGE_STARTS[stage + 1] - day : null;
  return { cycle, day, stage, daysToNext };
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
export function grewTo(before, after) {
  if (after <= before) return null;
  const from = growth(before).stage;
  const to = growth(after).stage;
  return to > from ? to : null;
}

/**
 * 合計が total 日のとき、次の✓（＋1日）で次の段階へ育つか。
 * 育つ日は、ホームとカレンダーの✓の輪の色を少し変える（design.md「育つ日の✓」）
 */
export function growsOnNextCheck(total) {
  return grewTo(total, total + 1) !== null;
}
