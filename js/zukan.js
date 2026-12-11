// 図鑑の計算（2026-12-11 しお決定。くわしくは docs/requirements.md「図鑑」）。
// 図鑑のためのデータは保存しない。✓の記録から毎回ここで計算する（絵の段階と同じ考え方。保存すると記録と食い違うことがあるため）。
// そのため、書き出しファイルの形も変わらない。目標を消すと、図鑑からもその目標が消える。
import { CYCLE_DAYS, STAGE_STARTS } from "./growth.js";

/**
 * 1つの目標が図鑑に載るか、載るなら何を出すか。
 * @param {{ id: string, createdAt: string }} goal 目標
 * @param {{ goalId: string, date: string, done: boolean }[]} records 記録（ほかの目標の分がまざっていてもよい）
 * @returns {null | { goalId: string, firstBloom: string, blooms: string[], stageDates: string[] }}
 *   まだ1回も咲いていなければ null。
 *   blooms：咲いた日（合計30日・60日…になった✓の日）を古い順に。回数は blooms.length
 *   stageDates：1周目の6段階（種〜花）になった日。種は「種をまいた日」＝目標を作った日
 *              （押し忘れの✓で作った日より前の日を記録したときは、その日）
 */
export function goalBloom(goal, records) {
  const dates = records.filter((r) => r.goalId === goal.id && r.done).map((r) => r.date).sort();
  if (dates.length < CYCLE_DAYS) return null;
  const blooms = [];
  for (let n = CYCLE_DAYS; n <= dates.length; n += CYCLE_DAYS) blooms.push(dates[n - 1]);
  // 段階 k（1〜5）になったのは、STAGE_STARTS[k] 回目の✓の日（3回目＝芽、7回目＝葉…30回目＝花）
  const sown = goal.createdAt < dates[0] ? goal.createdAt : dates[0];
  const stageDates = STAGE_STARTS.map((n, k) => (k === 0 ? sown : dates[n - 1]));
  return { goalId: goal.id, firstBloom: blooms[0], blooms, stageDates };
}

/**
 * 図鑑の中身。花の種類ごとに1つにまとめる。
 * @param {object[]} goals 目標（作った順）
 * @param {object[]} records 記録
 * @returns {{ flower: string, firstBloom: string, goals: { goal: object, bloom: object }[] }[]}
 *   花の並び：その花が初めて咲いた日が新しい順（同じ日なら目標を作った順）
 *   花の中の目標の並び：咲いた日が古い順（上から読むと時間の順になる）
 *   まだ咲いていない花は入れない
 */
export function buildZukan(goals, records) {
  const byFlower = new Map();
  goals.forEach((goal, index) => {
    const bloom = goalBloom(goal, records);
    if (!bloom) return;
    if (!byFlower.has(goal.flower)) byFlower.set(goal.flower, { flower: goal.flower, firstBloom: bloom.firstBloom, index, goals: [] });
    const entry = byFlower.get(goal.flower);
    entry.goals.push({ goal, bloom, index });
    if (bloom.firstBloom < entry.firstBloom) entry.firstBloom = bloom.firstBloom;
  });
  const list = [...byFlower.values()];
  for (const e of list) {
    e.goals.sort((a, b) => a.bloom.firstBloom.localeCompare(b.bloom.firstBloom) || a.index - b.index);
    e.index = Math.min(...e.goals.map((g) => g.index));
  }
  list.sort((a, b) => b.firstBloom.localeCompare(a.firstBloom) || a.index - b.index);
  return list.map((e) => ({ flower: e.flower, firstBloom: e.firstBloom, goals: e.goals.map(({ goal, bloom }) => ({ goal, bloom })) }));
}
