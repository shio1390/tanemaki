// 目標と記録のデータを持つところ。
// 起動したときに IndexedDB（端末の中のデータベース）から全部読み込み、画面はこの写しを見て描く。
// 書き換えるときは、先に IndexedDB に保存し、保存できてから写しを直す（保存に失敗したのに画面だけ変わる、を防ぐ）。
import { todayKey, addDays } from "./date.js";
import { ICONS } from "./icons.js";
import { FLOWERS } from "./flowers.js";
import { getAll, put, remove, replaceAll, removeGoalWithRecords, requestPersist } from "./db.js";
import { GOAL_TYPES, validateStepNames, makeSteps, renameSteps, withStepDone } from "./steps.js";
import { canPlant, legacyPlanted } from "./garden.js";
import { randomFromFor } from "./growth.js";

export const NAME_MAX = 30; // 目標の名前の最大の文字数
export const LATE_DAYS = 2; // 押し忘れは2日前まで記録できる

let goals = [];
let records = []; // { id, goalId, date: "YYYY-MM-DD", done: true, memo: "" }
const listeners = new Set();

/** 起動時に1回呼ぶ。IndexedDB から読み込む */
export async function init() {
  const [g, r] = await Promise.all([getAll("goals"), getAll("records")]);
  // 作った順に並べる（order は作ったときの時刻の数字）
  goals = g.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  records = r;
  await addPlantedToOldGoals();
  await addRandomFromToOldGoals();
  requestPersist();
  notify();
}

/** データが変わったら呼んでほしい関数を登録する */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}

/**
 * 花壇ができる前（2026-12-21 より前）に作った目標に、植えた日の一覧（planted）を足して保存する。起動したときに1回だけ。
 * もう次の周へ進んでいる花は、咲いた日に植えたことにする（js/garden.js の legacyPlanted）。
 * 状態 "collected"（使っていなかった古い値）は "growing" にそろえる
 */
async function addPlantedToOldGoals() {
  for (const goal of goals) {
    if (Array.isArray(goal.planted) && goal.status !== "collected") continue;
    const updated = { ...goal, planted: Array.isArray(goal.planted) ? goal.planted : legacyPlanted(goal, records), status: goal.status === "done" ? "done" : "growing" };
    await put("goals", updated);
    goals = goals.map((g) => (g.id === goal.id ? updated : g));
  }
}

/**
 * 芽・葉・つぼみの日数が周ごとに変わる決まり（2026-12-31）より前に作った目標に、使いはじめる周（randomFrom）を足して保存する。
 * 今の周は前の決まりのまま、次の周から（途中で変えると、絵が前の段階に戻ったり、図鑑の日付が変わったりするため）
 */
async function addRandomFromToOldGoals() {
  for (const goal of goals) {
    if (goal.type === "steps" || goal.randomFrom) continue;
    const updated = { ...goal, randomFrom: randomFromFor(records.filter((r) => r.goalId === goal.id && r.done).length) };
    await put("goals", updated);
    goals = goals.map((g) => (g.id === goal.id ? updated : g));
  }
}

/** 目標の一覧（作った順。おわった目標も入る＝図鑑・花壇・設定用）。中身を書き換えられないよう、写しを返す */
export function listGoals() {
  return goals.map(copyGoal);
}

/** ホームとカレンダーに出す目標（作った順）。花壇に植えて「おわりにした」目標は入れない */
export function activeGoals() {
  return goals.filter((g) => g.status !== "done").map(copyGoal);
}

// ステップ・植えた日（配列の中のもの）まで写す。写しを書き換えても、元のデータが変わらないように
function copyGoal(g) {
  const copy = { ...g, planted: (g.planted ?? []).map((p) => ({ ...p })) };
  if (g.steps) copy.steps = g.steps.map((s) => ({ ...s }));
  return copy;
}

/** 番号をつくる。crypto.randomUUID は古い iPhone（iOS 15.3 以前）や http の場面で使えないので、そのときは代わりの方法で */
function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 入力を確かめる。問題があれば、画面に出す文を返す。問題なければ null
 * type は "daily"（毎日つづける。省略したときもこれ）か "steps"（挑戦する。steps に名前を5つ）
 */
export function validateGoalInput({ name, icon, flower, type = "daily", steps }) {
  const trimmed = (name ?? "").trim();
  if (trimmed.length === 0) return "目標の名前を入れてください";
  if ([...trimmed].length > NAME_MAX) return `目標の名前は${NAME_MAX}文字までです`;
  if (!ICONS.some((ic) => ic.key === icon)) return "アイコンを選んでください";
  const f = FLOWERS.find((fl) => fl.key === flower);
  if (!f || !f.ready) return "まく種を選んでください";
  if (!GOAL_TYPES.includes(type)) return "目標タイプを選んでください";
  if (type === "steps") return validateStepNames(steps);
  return null;
}

/** 目標を作って保存する。入力に問題があれば Error を投げる */
export async function addGoal({ name, icon, flower, type = "daily", steps }) {
  const problem = validateGoalInput({ name, icon, flower, type, steps });
  if (problem) throw new Error(problem);
  const goal = {
    id: newId(),
    name: name.trim(),
    icon,
    type, // "daily"＝毎日つづける／"steps"＝挑戦する。あとから変えない
    flower,
    createdAt: todayKey(),
    order: Date.now(), // 並べる順番（作った時刻）
    status: "growing", // "growing"＝ホームにある／"done"＝花壇に植えておわりにした（js/garden.js）
    planted: [], // 花壇に植えた花（1回植えるごとに1つ。{ on: 植えた日, x, y: 場所 }）
  };
  if (type === "steps") goal.steps = makeSteps(steps); // 挑戦する：ステップ5つ（できた日はまだ null）
  else goal.randomFrom = 1; // 毎日つづける：1周目から、芽・葉・つぼみの日数が周ごとに変わる（js/growth.js）
  await put("goals", goal);
  goals.push(goal);
  notify();
  return copyGoal(goal);
}

/** 中身の目標（写しではない）。見つからなければ Error を投げる。書き換える関数の中だけで使う */
function goalOrThrow(id) {
  const goal = goals.find((g) => g.id === id);
  if (!goal) throw new Error("目標が見つかりません");
  return goal;
}

/** 1つの目標（写し）。見つからなければ null */
export function findGoal(id) {
  const g = goals.find((x) => x.id === id);
  return g ? copyGoal(g) : null;
}

/**
 * 目標の名前とアイコン（挑戦するなら、ステップの名前も）を変えて保存する。種（花）と目標タイプは変えない。
 * なぜ変えないか：途中で花やタイプが変わると、カレンダーのスタンプや今までの絵の流れが別のものになってしまうため。
 * ステップの名前を変えても、できた日はそのまま残す。
 */
export async function updateGoal(id, { name, icon, steps }) {
  const goal = goalOrThrow(id);
  const isSteps = goal.type === "steps";
  const problem = validateGoalInput({ name, icon, flower: goal.flower, type: goal.type, steps: isSteps ? (steps ?? goal.steps.map((s) => s.name)) : undefined });
  if (problem) throw new Error(problem);
  const updated = { ...goal, name: name.trim(), icon };
  if (isSteps && steps) updated.steps = renameSteps(goal.steps, steps);
  await put("goals", updated);
  goals = goals.map((g) => (g.id === id ? updated : g));
  notify();
}

/** 目標を、その記録といっしょに消す（元に戻せない） */
export async function deleteGoal(id) {
  goalOrThrow(id);
  await removeGoalWithRecords(id);
  goals = goals.filter((g) => g.id !== id);
  records = records.filter((r) => r.goalId !== id);
  notify();
}

// ---- 花壇（js/garden.js・docs/requirements.md「花壇」） ----

/**
 * 咲いた花を花壇の x・y（自分で押した場所）に植える（今日の日付）。
 * 挑戦する目標は植えたらおわり（ホームから外す）。毎日つづけるは end で選ぶ（true＝おわりにする、false＝つづける）
 */
export async function plantFlower(goalId, { end = false, x, y }, today = todayKey()) {
  const goal = goalOrThrow(goalId);
  if (!canPlant(goal, records)) throw new Error("植えられる花がありません");
  const updated = { ...goal, planted: [...(goal.planted ?? []), { on: today, x, y }], status: goal.type === "steps" || end ? "done" : "growing" };
  await put("goals", updated);
  goals = goals.map((g) => (g.id === goalId ? updated : g));
  notify();
}

/** 植えた花を植えかえる（n 回目に植えた花を、x・y へ）。植えた日は変えない */
export async function movePlant(goalId, n, x, y) {
  const goal = goalOrThrow(goalId);
  if (!goal.planted?.[n]) throw new Error("花が見つかりません");
  const updated = { ...goal, planted: goal.planted.map((p, i) => (i === n ? { ...p, x, y } : p)) };
  await put("goals", updated);
  goals = goals.map((g) => (g.id === goalId ? updated : g));
  notify();
}

/** おわった目標をホームに戻す（設定から）。花壇の花はそのまま */
export async function bringBackGoal(goalId) {
  const goal = goalOrThrow(goalId);
  const updated = { ...goal, status: "growing" };
  await put("goals", updated);
  goals = goals.map((g) => (g.id === goalId ? updated : g));
  notify();
}

// ---- 記録 ----

function recordId(goalId, date) {
  return `${goalId}:${date}`;
}

/** 記録の一覧（写し）。図鑑の計算に使う */
export function listRecords() {
  return records.map((r) => ({ ...r }));
}

/** その日に✓してあるか */
export function isDone(goalId, date) {
  return records.some((r) => r.id === recordId(goalId, date) && r.done);
}

/**
 * ✓した日の合計。upTo を渡すと、その日までの合計（その日を含む）
 * 絵の段階は保存せず、この合計から毎回計算する
 */
export function totalDays(goalId, upTo = null) {
  return records.filter((r) => r.goalId === goalId && r.done && (upTo === null || r.date <= upTo)).length;
}

/** その日を記録できるか（今日と、押し忘れの2日前まで。未来の日はだめ） */
export function canRecord(date, today = todayKey()) {
  return date <= today && date >= addDays(today, -LATE_DAYS);
}

/** ✓をつける／外す（毎日つづける目標だけ）。保存してから画面に反映する */
export async function toggleDone(goalId, date) {
  const goal = goalOrThrow(goalId);
  if (goal.type === "steps") throw new Error("挑戦する目標は、ステップを選んで記録します");
  if (!canRecord(date)) throw new Error("この日は記録できません");
  const id = recordId(goalId, date);
  if (isDone(goalId, date)) {
    await remove("records", id);
    records = records.filter((r) => r.id !== id);
  } else {
    const record = { id, goalId, date, done: true, memo: "" };
    await put("records", record);
    records = records.filter((r) => r.id !== id).concat(record);
  }
  notify();
}

// ---- 挑戦する目標のステップ ----

/**
 * ステップを「できた」にする（今日の日付）、または取り消す。保存してから画面に反映する。
 * 押し忘れの2日前ルールは使わない（2026-12-11 しお決定。1日ずれても困ることが少ないため）
 * @param {boolean} done true＝できた、false＝取り消す
 */
export async function setStepDone(goalId, index, done, today = todayKey()) {
  const goal = goalOrThrow(goalId);
  if (goal.type !== "steps") throw new Error("ステップのない目標です");
  const updated = { ...goal, steps: withStepDone(goal.steps, index, done ? today : null) };
  await put("goals", updated);
  goals = goals.map((g) => (g.id === goalId ? updated : g));
  notify();
}

// ---- 書き出し・読み込み ----

/** 書き出す用に、目標と記録の写しを返す */
export function snapshot() {
  return { goals: goals.map(copyGoal), records: records.map((r) => ({ ...r })) };
}

/** 読み込んだデータで、今のデータをまるごと置きかえる（中身は backup.js の parseImport で確かめてあること） */
export async function replaceData(data) {
  await replaceAll(data.goals, data.records);
  goals = data.goals.map(copyGoal).sort((a, b) => a.order - b.order);
  records = data.records.map((r) => ({ ...r }));
  notify();
}

/** いちばん古い記録の日と、いちばん新しい記録の日（書き出しのお知らせに使う）。記録がなければ null
 * 記録＝毎日つづけるの✓と、挑戦するのステップができた日 */
export function recordRange() {
  const dates = records.map((r) => r.date)
    .concat(goals.flatMap((g) => (g.steps ?? []).map((s) => s.doneOn).filter((d) => d !== null)))
    .sort();
  if (dates.length === 0) return { first: null, latest: null };
  return { first: dates[0], latest: dates[dates.length - 1] };
}
