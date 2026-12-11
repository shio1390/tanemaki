// 書き出し（JSON ファイルにする）と読み込み（JSON ファイルを確かめてから使う）。
// 読み込むファイルは、自分で書き出したものでも中身を必ず確かめる。
// なぜ：ファイルは書き換えられることがあり、形の違うデータを入れると、アプリが動かなくなったり記録が壊れたりするため。
// 確かめ方：「知っている項目だけを、決まった型で」取り出して新しく作り直す。知らない項目は捨てる。
import { toKey, fromKey } from "./date.js";
import { ICONS } from "./icons.js";
import { FLOWERS } from "./flowers.js";

export const APP_ID = "tanemaki";
export const DATA_VERSION = 1; // データの形を変えたら上げる。古い版を読めるようにするかは、そのとき決める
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
 * @returns {{ goals: object[], records: object[] }}
 */
export function parseImport(text) {
  if (typeof text !== "string") throw new Error("ファイルを読めませんでした");
  if (text.length > MAX_FILE_BYTES) throw new Error("ファイルが大きすぎます");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("JSON の形になっていないファイルです");
  }
  if (!isPlainObject(data) || data.app !== APP_ID) throw new Error("たねまき手帳で書き出したファイルではありません");
  if (data.version !== DATA_VERSION) throw new Error(`このファイルの版（${String(data.version)}）は読めません`);
  if (!Array.isArray(data.goals) || !Array.isArray(data.records)) throw new Error("目標か記録の欄がありません");

  const goals = data.goals.map((g, i) => cleanGoal(g, i + 1));
  const goalIds = new Set();
  for (const g of goals) {
    if (goalIds.has(g.id)) throw new Error("同じ番号の目標が2つあります");
    goalIds.add(g.id);
  }

  const records = data.records.map((r, i) => cleanRecord(r, i + 1, goalIds));
  const recordIds = new Set();
  for (const r of records) {
    if (recordIds.has(r.id)) throw new Error("同じ日の記録が2つあります");
    recordIds.add(r.id);
  }
  return { goals, records };
}

function cleanGoal(g, n) {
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
  if (goal.type !== "daily") throw new Error(`${where}の型が正しくありません`);
  if (!FLOWERS.some((f) => f.key === goal.flower)) throw new Error(`${where}の種が正しくありません`);
  if (!isDateKey(goal.createdAt)) throw new Error(`${where}の作った日が正しくありません`);
  if (typeof goal.order !== "number" || !Number.isFinite(goal.order)) throw new Error(`${where}の並び順が正しくありません`);
  if (goal.status !== "growing" && goal.status !== "collected") throw new Error(`${where}の状態が正しくありません`);
  return goal;
}

function cleanRecord(r, n, goalIds) {
  const where = `${n}つ目の記録`;
  if (!isPlainObject(r)) throw new Error(`${where}の形が正しくありません`);
  if (typeof r.goalId !== "string" || !goalIds.has(r.goalId)) throw new Error(`${where}の目標が見つかりません`);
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
