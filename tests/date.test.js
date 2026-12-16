import { test, equal } from "./test-lib.js";
import { addDays, monthWeeks, toKey, formatShort } from "../js/date.js";

test("addDays：月や年をまたいでも正しい", () => { equal(addDays("2026-12-31", 1), "2027-01-01"); equal(addDays("2026-03-01", -1), "2026-02-28"); });
test("toKey：ローカル時刻の日付になる（深夜0時台も前の日にならない）", () => equal(toKey(new Date(2026, 11, 11, 0, 5)), "2026-12-11"));
test("monthWeeks：2026年12月は火曜はじまり・5週", () => {
  const w = monthWeeks(2026, 12);
  equal(w.length, 5); equal(w[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  equal(w[4], ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
});
test("monthWeeks：2026年2月は28日まで", () => equal(monthWeeks(2026, 2).flat().filter(Boolean).length, 28));
test("formatShort：月と日だけの短い形（0をつけない）", () => { equal(formatShort("2026-12-11"), "12/11"); equal(formatShort("2027-01-05"), "1/5"); });
