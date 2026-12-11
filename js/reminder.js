// 書き出しのお知らせ（ホームの上に出す小さな箱）。通知（プッシュ）ではなく、アプリを開いたときだけ見える。
// なぜ要るか：記録はこの端末の中にしかないので、機種変更・故障・アプリを消したときに無くなる。
// 書き出したファイルが手元にあれば、読み込んで元に戻せる。
import { addDays } from "./date.js";

export const REMIND_DAYS = 30; // 最後の書き出しから、この日数がたったら出す
export const SNOOZE_DAYS = 7; // 「あとで」を押したら、この日数は出さない

/**
 * お知らせを出すか。日付はすべて YYYY-MM-DD（無いものは null）
 * @param {object} p
 * @param {string} p.today 今日
 * @param {string|null} p.lastExport 最後に書き出した日
 * @param {string|null} p.snoozedUntil 「あとで」を押して、この日まで出さない
 * @param {string|null} p.firstRecord いちばん古い✓の日
 * @param {string|null} p.latestRecord いちばん新しい✓の日
 * @returns {{ show: boolean, days: number|null }} days は最後の書き出しからの日数（書き出したことがなければ null）
 */
export function backupReminder({ today, lastExport, snoozedUntil, firstRecord, latestRecord }) {
  const hide = { show: false, days: null };
  if (!firstRecord || !latestRecord) return hide; // まだ記録がない＝守るものがない
  if (snoozedUntil && today < snoozedUntil) return hide;
  if (lastExport && latestRecord <= lastExport) return hide; // 書き出したあと、新しい記録がない
  const from = lastExport ?? firstRecord; // 書き出したことがなければ、最初に✓した日から数える
  if (addDays(from, REMIND_DAYS) > today) return hide;
  return { show: true, days: lastExport ? daysBetween(lastExport, today) : null };
}

/** a から b まで何日か（a・b は YYYY-MM-DD） */
export function daysBetween(a, b) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  // 両方を UTC の 0 時にそろえて引き算する（日付だけの差なので、時差や夏時間の影響を受けない）
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}
