// 目標と記録のデータを持つところ。
// 起動したときに IndexedDB（端末の中のデータベース）から全部読み込み、画面はこの写しを見て描く。
// 書き換えるときは、先に IndexedDB に保存し、保存できてから写しを直す（保存に失敗したのに画面だけ変わる、を防ぐ）。
import { todayKey, addDays } from "./date.js";
import { ICONS } from "./icons.js";
import { FLOWERS } from "./flowers.js";
import { getAll, put, remove, replaceAll, removeGoalWithRecords, requestPersist } from "./db.js";
import { GOAL_TYPES, validateStepNames, makeSteps, renameSteps, withStepDone } from "./steps.js";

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

/** 目標の一覧（作った順）。中身を書き換えられないよう、写しを返す */
export function listGoals() {
  return goals.map(copyGoal);
}
// ステップ（配列の中のもの）まで写す。写しを書き換えても、元のデータが変わらないように
function copyGoal(g) {
  return g.steps ? { ...g, steps: g.steps.map((s) => ({ ...s })) } : { ...g };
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
    status: "growing", // 今は "growing" だけを使う（図鑑は記録から計算するので "collected" は使わない。読み込みの点検のために残している）
  };
  if (type === "steps") goal.steps = makeSteps(steps); // 挑戦する：ステップ5つ（できた日はまだ null）
  await put("goals", goal);
  goals.push(goal);
  notify();
  return copyGoal(goal);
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
  const goal = goals.find((g) => g.id === id);
  if (!goal) throw new Error("目標が見つかりません");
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
  if (!goals.some((g) => g.id === id)) throw new Error("目標が見つかりません");
  await removeGoalWithRecords(id);
  goals = goals.filter((g) => g.id !== id);
  records = records.filter((r) => r.goalId !== id);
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
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) throw new Error("目標が見つかりません");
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
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) throw new Error("目標が見つかりません");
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
