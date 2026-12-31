// 書き出し（JSON ファイルにする）と読み込み（JSON ファイルを確かめてから使う）。
// 読み込むファイルは、自分で書き出したものでも中身を必ず確かめる。
// なぜ：ファイルは書き換えられることがあり、形の違うデータを入れると、アプリが動かなくなったり記録が壊れたりするため。
// 確かめ方：「知っている項目だけを、決まった型で」取り出して新しく作り直す。知らない項目は捨てる。
import { randomFromFor } from "./growth.js";
import { toKey, fromKey, todayKey } from "./date.js";
import { ICONS } from "./icons.js";
import { FLOWERS } from "./flowers.js";
import { GOAL_TYPES, STEP_COUNT, STEP_NAME_MAX } from "./steps.js";
import { GOAL_STATUSES, GARDEN_WIDTH, GARDEN_MAX_HEIGHT, legacyPlanted } from "./garden.js";

export const APP_ID = "tanemaki";
export const DATA_VERSION = 4; // データの形を変えたら上げる。
// 版の歴史：1＝毎日つづけるだけ／2＝「挑戦する」目標（type "steps" と steps）を足した（2026-12-11）／
//          3＝花壇（植えた花 planted＝{ on: 植えた日, x, y: 場所 } と、状態 "done"＝植えておわりにした）を足した（2026-12-21）／
//          4＝芽・葉・つぼみの日数が周ごとに変わる決まりを使いはじめる周 randomFrom（毎日つづけるだけ）を足した（2026-12-31）
// 読める版：1・2・3・4。1 のファイルは「全部が毎日つづける」として読む（1 の目標に steps はないので、そのままでよい）。
// 1・2 のファイルには植えた日がないので、アプリを新しくしたときと同じ決まりで足す（js/garden.js の legacyPlanted）。
// 3 までのファイルには randomFrom がないので、今の周は前の決まりのまま、次の周から変わるようにする（js/growth.js の randomFromFor）
export const READABLE_VERSIONS = [1, 2, 3, 4];
const RANDOM_FROM_MAX = 10000; // randomFrom の上限（おかしなファイルを止めるため）
const PLANTED_MAX = 1000; // 1つの目標で植えられる数の上限（30日ごとに1回なら80年分。おかしなファイルを止めるため）
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB より大きいファイルは読まない（文字だけなら十分すぎる大きさ）
const NAME_MAX = 30;
const MEMO_MAX = 200;
const ID_MAX = 100;

/** 書き出す中身をつくる */
export function buildExport(goals, records, now = new Date()) {
  return {
    app: APP_ID,
    version: DATA_VERSION,
    exportedAt: toKey(now),
    goals: goals.map((g) => ({ ...g })),
    records: records.map((r) => ({ ...r })),
  };
}

/** 書き出すファイルの名前（例 tanemaki-2026-12-11.json） */
export function exportFileName(now = new Date()) {
  return `${APP_ID}-${toKey(now)}.json`;
}

/**
 * 読み込んだ文字を確かめて、使える形にして返す。
 * 問題があれば、画面に出せる日本語の Error を投げる。
 * @returns {{ goals: object[], records: object[], version: number, exportedAt: string|null }}
 *   version＝ファイルの版、exportedAt＝書き出した日（日付でない・未来なら null。記録そのものではないので、おかしくても読み込みは止めない）
 */
export function parseImport(text, today = todayKey()) {
  if (typeof text !== "string") throw new Error("ファイルを読めませんでした");
  if (text.length > MAX_FILE_BYTES) throw new Error("ファイルが大きすぎます");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("JSON の形になっていないファイルです");
  }
  if (!isPlainObject(data) || data.app !== APP_ID) throw new Error("たねまき手帳で書き出したファイルではありません");
  if (!READABLE_VERSIONS.includes(data.version)) throw new Error(`このファイルの版（${String(data.version)}）は読めません。アプリを新しくしてから読み込んでください`);
  if (!Array.isArray(data.goals) || !Array.isArray(data.records)) throw new Error("目標か記録の欄がありません");

  const goals = data.goals.map((g, i) => cleanGoal(g, i + 1, data.version, today));
  const goalIds = new Set();
  for (const g of goals) {
    if (goalIds.has(g.id)) throw new Error("同じ番号の目標が2つあります");
    goalIds.add(g.id);
  }

  // 毎日つづけるの目標だけが✓の記録を持てる（挑戦するはステップの中に、できた日を持つ）
  const dailyIds = new Set(goals.filter((g) => g.type === "daily").map((g) => g.id));
  const records = data.records.map((r, i) => cleanRecord(r, i + 1, goalIds, dailyIds));
  const recordIds = new Set();
  for (const r of records) {
    if (recordIds.has(r.id)) throw new Error("同じ日の記録が2つあります");
    recordIds.add(r.id);
  }
  // 1・2 の版には植えた日がない：アプリを新しくしたときと同じ決まりで足す
  for (const g of goals) if (g.planted === null) g.planted = legacyPlanted(g, records);
  // 3 までの版には randomFrom がない：アプリを新しくしたときと同じ決まりで足す
  for (const g of goals) if (g.randomFrom === null) g.randomFrom = randomFromFor(records.filter((r) => r.goalId === g.id).length);
  const exportedAt = isDateKey(data.exportedAt) && data.exportedAt <= today ? data.exportedAt : null;
  return { goals, records, version: data.version, exportedAt };
}

function cleanGoal(g, n, version, today) {
  const where = `${n}つ目の目標`;
  if (!isPlainObject(g)) throw new Error(`${where}の形が正しくありません`);
  const name = typeof g.name === "string" ? g.name.trim() : "";
  const goal = {
    id: checkId(g.id, where),
    name,
    icon: g.icon,
    type: g.type,
    flower: g.flower,
    createdAt: g.createdAt,
    order: g.order === undefined ? n : g.order,
    status: g.status,
  };
  if (name.length === 0 || [...name].length > NAME_MAX) throw new Error(`${where}の名前が正しくありません`);
  if (!ICONS.some((ic) => ic.key === goal.icon)) throw new Error(`${where}のアイコンが正しくありません`);
  // 版1 は毎日つづけるだけ。版2 から挑戦する（steps）も
  const types = version === 1 ? ["daily"] : GOAL_TYPES;
  if (!types.includes(goal.type)) throw new Error(`${where}の型が正しくありません`);
  if (!FLOWERS.some((f) => f.key === goal.flower)) throw new Error(`${where}の種が正しくありません`);
  if (!isDateKey(goal.createdAt)) throw new Error(`${where}の作った日が正しくありません`);
  if (typeof goal.order !== "number" || !Number.isFinite(goal.order)) throw new Error(`${where}の並び順が正しくありません`);
  // 状態：1・2 の版は "growing"（と使っていなかった "collected"）だけ → どちらも "growing" に。3 の版は "growing" か "done"
  const statuses = version >= 3 ? GOAL_STATUSES : ["growing", "collected"];
  if (!statuses.includes(goal.status)) throw new Error(`${where}の状態が正しくありません`);
  if (goal.status === "collected") goal.status = "growing";
  if (goal.type === "steps") goal.steps = cleanSteps(g.steps, where, goal.createdAt, today);
  if (goal.type === "daily") {
    goal.randomFrom = version >= 4 ? g.randomFrom : null; // null は記録を読んだあとに足す
    if (version >= 4 && !(Number.isInteger(g.randomFrom) && g.randomFrom >= 1 && g.randomFrom <= RANDOM_FROM_MAX)) throw new Error(`${where}の育ち方が正しくありません`);
  }
  goal.planted = version >= 3 ? cleanPlanted(g.planted, where, goal, today) : null; // null は記録を読んだあとに足す
  return goal;
}

/**
 * 花壇に植えた花の一覧を確かめて作り直す（版3から）。1つは { on, x, y }。
 * on：実在する日付で、作った日より前でも今日より後でもなく、古い順。挑戦する目標は1回まで（咲くのは1回だけのため）
 * x・y：花壇の中の場所（x は 0〜360、y は 0〜5000 の数）。どちらも null なら「場所なし＝自動で並べる」
 */
function cleanPlanted(planted, where, goal, today) {
  const at = `${where}の植えた花`;
  if (!Array.isArray(planted) || planted.length > (goal.type === "steps" ? 1 : PLANTED_MAX)) throw new Error(`${at}が正しくありません`);
  const inRange = (v, max) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
  return planted.map((p, i) => {
    if (!isPlainObject(p)) throw new Error(`${at}が正しくありません`);
    const { on } = p;
    if (!isDateKey(on) || on < goal.createdAt || on > today || (i > 0 && on < planted[i - 1].on)) throw new Error(`${at}の日付が正しくありません`);
    const x = p.x ?? null, y = p.y ?? null;
    const noSpot = x === null && y === null;
    if (!noSpot && !(inRange(x, GARDEN_WIDTH) && inRange(y, GARDEN_MAX_HEIGHT))) throw new Error(`${at}の場所が正しくありません`);
    return { on, x, y };
  });
}

/**
 * 挑戦する目標のステップを確かめて作り直す。
 * ちょうど5つ・名前は1〜30文字・できた日は null か実在する日付で、作った日より前でも、今日より後でもない
 */
function cleanSteps(steps, where, createdAt, today) {
  if (!Array.isArray(steps) || steps.length !== STEP_COUNT) throw new Error(`${where}のステップの数が正しくありません`);
  return steps.map((s, i) => {
    const at = `${where}の${i + 1}つ目のステップ`;
    if (!isPlainObject(s)) throw new Error(`${at}の形が正しくありません`);
    const name = typeof s.name === "string" ? s.name.trim() : "";
    if (name.length === 0 || [...name].length > STEP_NAME_MAX) throw new Error(`${at}の名前が正しくありません`);
    const doneOn = s.doneOn === undefined ? null : s.doneOn;
    if (doneOn !== null && (!isDateKey(doneOn) || doneOn < createdAt || doneOn > today)) throw new Error(`${at}のできた日が正しくありません`);
    return { name, doneOn };
  });
}

function cleanRecord(r, n, goalIds, dailyIds) {
  const where = `${n}つ目の記録`;
  if (!isPlainObject(r)) throw new Error(`${where}の形が正しくありません`);
  if (typeof r.goalId !== "string" || !goalIds.has(r.goalId)) throw new Error(`${where}の目標が見つかりません`);
  if (!dailyIds.has(r.goalId)) throw new Error(`${where}は、✓の記録を持たない目標（挑戦する）のものです`);
  if (!isDateKey(r.date)) throw new Error(`${where}の日付が正しくありません`);
  if (r.done !== true) throw new Error(`${where}の✓が正しくありません`);
  const memo = r.memo === undefined ? "" : r.memo;
  if (typeof memo !== "string" || [...memo].length > MEMO_MAX) throw new Error(`${where}のメモが正しくありません`);
  // id は目標と日付から作り直す（ファイルの中の id は信用しない）
  return { id: `${r.goalId}:${r.date}`, goalId: r.goalId, date: r.date, done: true, memo };
}

function checkId(id, where) {
  if (typeof id !== "string" || id.length === 0 || id.length > ID_MAX || id.includes(":")) {
    throw new Error(`${where}の番号が正しくありません`);
  }
  return id;
}

/** YYYY-MM-DD で、しかも実在する日か（2026-02-30 などは不可） */
export function isDateKey(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && toKey(fromKey(value)) === value;
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * 読み込みの確認で見せる中身の数え方。
 * checks＝✓の件数（日数ではない。同じ日に2つの目標に✓すると2件）、steps＝挑戦する目標のできたステップの数、
 * ended＝おわった目標の数（goals の中に入っている）、planted＝花壇に植えた花の数、latest＝最後に記録した日
 * @param {{goals: object[], records: object[]}} data
 */
export function summarize(data) {
  const checks = data.records.filter((r) => r.done).length;
  const stepDays = data.goals.flatMap((g) => (g.steps ?? []).map((s) => s.doneOn).filter((d) => d !== null));
  const dates = data.records.filter((r) => r.done).map((r) => r.date).concat(stepDays).sort();
  const ended = data.goals.filter((g) => g.status === "done").length;
  const planted = data.goals.reduce((n, g) => n + (g.planted ?? []).length, 0);
  return { goals: data.goals.length, ended, checks, steps: stepDays.length, planted, latest: dates.length ? dates[dates.length - 1] : null };
}
