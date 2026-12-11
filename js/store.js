// 目標のデータを持つところ。
// D1 ではまだ「メモリの中」だけに置く（ページを開き直すと消える）。
// D3 で IndexedDB（端末の中のデータベース）に保存するように変える。外部のサーバーには送らない。
import { todayKey } from "./date.js";
import { ICONS } from "./icons.js";
import { FLOWERS } from "./flowers.js";

export const NAME_MAX = 30; // 目標の名前の最大の文字数

const goals = [];
const listeners = new Set();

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
  return goals.map((g) => ({ ...g }));
}

/** 番号をつくる。crypto.randomUUID は古い iPhone（iOS 15.3 以前）や http の場面で使えないので、そのときは代わりの方法で */
function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 入力を確かめる。問題があれば、画面に出す文を返す。問題なければ null
 */
export function validateGoalInput({ name, icon, flower }) {
  const trimmed = (name ?? "").trim();
  if (trimmed.length === 0) return "目標の名前を入れてください";
  if ([...trimmed].length > NAME_MAX) return `目標の名前は${NAME_MAX}文字までです`;
  if (!ICONS.some((ic) => ic.key === icon)) return "アイコンを選んでください";
  const f = FLOWERS.find((fl) => fl.key === flower);
  if (!f || !f.ready) return "まく種を選んでください";
  return null;
}

/** 目標を作る。入力に問題があれば Error を投げる */
export function addGoal({ name, icon, flower }) {
  const problem = validateGoalInput({ name, icon, flower });
  if (problem) throw new Error(problem);
  const goal = {
    id: newId(),
    name: name.trim(),
    icon,
    type: "daily", // 毎日つづける（v0.1 はこの型だけ）
    flower,
    createdAt: todayKey(),
    status: "growing", // 育成中（図鑑入りは v0.3）
  };
  goals.push(goal);
  notify();
  return { ...goal };
}
