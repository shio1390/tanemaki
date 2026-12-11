import { test, equal, throws } from "./test-lib.js";
import { buildExport, parseImport, exportFileName, isDateKey } from "../js/backup.js";

const goal = { id: "g1", name: "爪をかまない", icon: "hand", type: "daily", flower: "alstroemeria", createdAt: "2026-12-01", order: 1, status: "growing" };
const rec = { id: "g1:2026-12-10", goalId: "g1", date: "2026-12-10", done: true, memo: "" };
const valid = () => buildExport([goal], [rec], new Date(2026, 11, 11, 9));
const text = (obj) => JSON.stringify(obj);

test("書き出して読み込むと、同じ目標と記録に戻る", () => {
  const back = parseImport(text(valid()));
  equal(back.goals, [goal]); equal(back.records, [rec]);
});
test("書き出しに app と version が入っている", () => { const d = valid(); equal([d.app, d.version, d.exportedAt], ["tanemaki", 1, "2026-12-11"]); });
test("ファイル名は tanemaki-日付.json", () => equal(exportFileName(new Date(2026, 11, 11, 0, 30)), "tanemaki-2026-12-11.json"));
test("JSON でないファイルは拒む", () => throws(() => parseImport("こんにちは")));
test("ほかのアプリのファイルは拒む", () => throws(() => parseImport(text({ ...valid(), app: "other" }))));
test("版がちがうファイルは拒む", () => throws(() => parseImport(text({ ...valid(), version: 2 }))));
test("目標の欄がないファイルは拒む", () => { const d = valid(); delete d.goals; throws(() => parseImport(text(d))); });
test("名前が空・長すぎる目標は拒む", () => {
  throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, name: "  " }] })));
  throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, name: "あ".repeat(31) }] })));
});
test("知らないアイコン・種は拒む", () => {
  throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, icon: "star" }] })));
  throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, flower: "rose" }] })));
});
test("ありえない日付（2月30日）は拒む", () => throws(() => parseImport(text({ ...valid(), records: [{ ...rec, date: "2026-02-30", id: "g1:2026-02-30" }] }))));
test("ない目標の記録は拒む", () => throws(() => parseImport(text({ ...valid(), records: [{ ...rec, goalId: "zzz" }] }))));
test("同じ日の記録が2つあると拒む", () => throws(() => parseImport(text({ ...valid(), records: [rec, { ...rec }] }))));
test("同じ番号の目標が2つあると拒む", () => throws(() => parseImport(text({ ...valid(), goals: [goal, { ...goal }] }))));
test("✓が true でない記録は拒む", () => throws(() => parseImport(text({ ...valid(), records: [{ ...rec, done: "yes" }] }))));
test("知らない項目は捨てる", () => {
  const back = parseImport(text({ ...valid(), goals: [{ ...goal, evil: "<script>" }], records: [{ ...rec, extra: 1 }] }));
  equal(Object.keys(back.goals[0]).includes("evil"), false); equal(Object.keys(back.records[0]).includes("extra"), false);
});
test("記録の id はファイルのものを使わず作り直す", () => equal(parseImport(text({ ...valid(), records: [{ ...rec, id: "ちがう" }] })).records[0].id, "g1:2026-12-10"));
test("名前に < > があっても、ただの文字として受け取る", () => equal(parseImport(text({ ...valid(), goals: [{ ...goal, name: "<b>早く</b>" }] })).goals[0].name, "<b>早く</b>"));
test("isDateKey：正しい日付だけ true", () => { equal(isDateKey("2026-12-11"), true); equal(isDateKey("2026-13-01"), false); equal(isDateKey("2026-1-1"), false); });
