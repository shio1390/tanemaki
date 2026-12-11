import { test, equal } from "./test-lib.js";
import { backupReminder, daysBetween, REMIND_DAYS } from "../js/reminder.js";

const base = { today: "2026-12-11", lastExport: null, snoozedUntil: null, firstRecord: "2026-12-01", latestRecord: "2026-12-11" };

test("書き出しのお知らせ：日数の設定は30日", () => equal(REMIND_DAYS, 30));
test("daysBetween：月や年をまたいでも正しい", () => { equal(daysBetween("2026-12-01", "2026-12-31"), 30); equal(daysBetween("2026-12-31", "2027-01-01"), 1); equal(daysBetween("2026-02-28", "2026-03-01"), 1); });
test("記録がなければ出さない", () => equal(backupReminder({ ...base, firstRecord: null, latestRecord: null }).show, false));
test("書き出したことがなく、最初の✓から29日なら出さない", () => equal(backupReminder({ ...base, firstRecord: "2026-11-12" }).show, false));
test("書き出したことがなく、最初の✓から30日なら出す（日数は null）", () => equal(backupReminder({ ...base, firstRecord: "2026-11-11" }), { show: true, days: null }));
test("最後の書き出しから30日・その後に記録ありなら出す", () => equal(backupReminder({ ...base, lastExport: "2026-11-11" }), { show: true, days: 30 }));
test("最後の書き出しから29日なら出さない", () => equal(backupReminder({ ...base, lastExport: "2026-11-12" }).show, false));
test("書き出したあとに新しい記録がなければ出さない", () => equal(backupReminder({ ...base, lastExport: "2026-11-01", latestRecord: "2026-11-01" }).show, false));
test("「あとで」の期間中は出さない／期間が過ぎたら出す", () => {
  equal(backupReminder({ ...base, lastExport: "2026-11-01", snoozedUntil: "2026-12-12" }).show, false);
  equal(backupReminder({ ...base, lastExport: "2026-11-01", snoozedUntil: "2026-12-11" }).show, true);
});
