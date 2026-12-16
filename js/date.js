// 日付は「端末のローカル時刻（日本時間）」で YYYY-MM-DD の文字にして扱う。
// なぜ：new Date().toISOString() は UTC（世界標準時）に直すので、
// 日本の朝 0:00〜8:59 に使うと「前の日」になってしまう（9時間ずれるため）。

/** Date を YYYY-MM-DD（ローカル時刻）にする */
export function toKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 今日の YYYY-MM-DD */
export function todayKey() {
  return toKey(new Date());
}

/** YYYY-MM-DD を、その日の正午のローカル時刻の Date にする（正午にするのは、夏時間などで日付がずれないようにするため） */
export function fromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** key から n 日ずらした YYYY-MM-DD（n はマイナスも可） */
export function addDays(key, n) {
  const date = fromKey(key);
  date.setDate(date.getDate() + n);
  return toKey(date);
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

/** 「12月11日（木）」の形 */
export function formatJa(key) {
  const date = fromKey(key);
  return `${date.getMonth() + 1}月${date.getDate()}日（${WEEK[date.getDay()]}）`;
}

/** 「12/11」の形（ステップのできた日や図鑑の小さな日付） */
export function formatShort(key) {
  const date = fromKey(key);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/**
 * 月のカレンダーのマス（月曜はじまり）。
 * @param {number} year 例 2026
 * @param {number} month 1〜12
 * @returns {(string|null)[][]} 週ごとの配列。月の外のマスは null
 */
export function monthWeeks(year, month) {
  const first = new Date(year, month - 1, 1, 12);
  const days = new Date(year, month, 0, 12).getDate(); // 次の月の0日目＝この月の最後の日
  const lead = (first.getDay() + 6) % 7; // 月曜を0にした、1日の曜日
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(toKey(new Date(year, month - 1, d, 12)));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
