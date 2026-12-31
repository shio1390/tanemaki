import { test, equal } from "./test-lib.js";
import { goalBloom, buildZukan } from "../js/zukan.js";
import { makeSteps, withStepDone } from "../js/steps.js";
import { stageStarts } from "../js/growth.js";
import { addDays } from "../js/date.js";

// start から n 日続けて✓した記録を作る（skip に入れた日は飛ばす）
function days(goalId, start, n, skip = []) {
  const out = [];
  for (let i = 0; out.length < n; i++) {
    const date = addDays(start, i);
    if (!skip.includes(date)) out.push({ id: `${goalId}:${date}`, goalId, date, done: true, memo: "" });
  }
  return out;
}
const g = (id, flower, createdAt = "2026-10-01") => ({ id, name: id, icon: "book", flower, createdAt, status: "growing", order: 0 });

test("図鑑：合計29日はまだ載らない", () => equal(goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 29)), null));
test("図鑑：30日目に✓した日が咲いた日（1回）", () => {
  const b = goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 30));
  equal(b.blooms, ["2026-10-30"]); equal(b.firstBloom, "2026-10-30");
});
test("図鑑：合計60日で2回咲いた（2回目は60日目の✓の日）", () => equal(goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 60)).blooms, ["2026-10-30", "2026-11-29"]));
test("図鑑：合計59日なら1回のまま", () => equal(goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 59)).blooms.length, 1));
test("図鑑：6段階になった日（種＝作った日、芽＝3回目、葉＝7回目、つぼみ＝14回目、ふくらみ＝21回目、花＝30回目の✓）", () => {
  equal(goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 30)).stageDates,
    ["2026-10-01", "2026-10-03", "2026-10-07", "2026-10-14", "2026-10-21", "2026-10-30"]);
});
test("図鑑：休んだ日があっても「✓の回数」で数える", () => {
  const b = goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 30, ["2026-10-02", "2026-10-05"]));
  equal(b.stageDates[1], "2026-10-04"); equal(b.firstBloom, "2026-11-01");
});
test("図鑑：作った日より前に押し忘れの✓をしたら、種の日はその✓の日", () => equal(goalBloom(g("a", "gerbera", "2026-10-03"), days("a", "2026-10-01", 30)).stageDates[0], "2026-10-01"));
test("図鑑：✓を外した記録（done でない）やほかの目標の記録は数えない", () => {
  const recs = days("a", "2026-10-01", 29).concat(days("b", "2026-10-01", 40), [{ id: "a:x", goalId: "a", date: "2026-12-01", done: false, memo: "" }]);
  equal(goalBloom(g("a", "gerbera"), recs), null);
});
test("図鑑：記録の並びがばらばらでも日付の順に数える", () => equal(goalBloom(g("a", "gerbera"), days("a", "2026-10-01", 30).reverse()).firstBloom, "2026-10-30"));
test("図鑑：花の種類ごとに1つにまとまり、まだ咲いていない花は入らない", () => {
  const goals = [g("a", "gerbera"), g("b", "gerbera"), g("c", "sweetpea"), g("d", "alstroemeria")];
  const recs = [...days("a", "2026-10-01", 30), ...days("b", "2026-11-01", 30), ...days("c", "2026-10-05", 30), ...days("d", "2026-10-01", 10)];
  const z = buildZukan(goals, recs);
  equal(z.map((e) => e.flower), ["sweetpea", "gerbera"]); // スイートピーが初めて咲いたのは11/3、ガーベラは10/30
  equal(z[1].goals.map((x) => x.goal.id), ["a", "b"]); // 花の中は咲いた日が古い順
  equal(z[1].firstBloom, "2026-10-30");
});
test("図鑑：同じ花の2つ目の目標が咲いても、花の並びは「初めて咲いた日」で決まる", () => {
  const goals = [g("a", "gerbera"), g("b", "gerbera"), g("c", "sweetpea")];
  const z = buildZukan(goals, [...days("a", "2026-10-01", 30), ...days("b", "2026-11-20", 30), ...days("c", "2026-10-05", 30)]);
  equal(z.map((e) => e.flower), ["sweetpea", "gerbera"]);
});
test("図鑑：咲いた目標がなければ空", () => equal(buildZukan([g("a", "gerbera")], days("a", "2026-10-01", 5)), []));

// ---- 挑戦する目標（2026-12-11） ----
const NAMES = ["二重跳び3回", "二重跳び10回", "あやとび10回", "ハヤブサ1回", "ハヤブサ10回"];
function stepGoal(id, flower, doneDates, createdAt = "2026-09-20") {
  let steps = makeSteps(NAMES);
  doneDates.forEach((d, i) => { if (d) steps = withStepDone(steps, i, d); });
  return { id, name: id, icon: "shoe", type: "steps", flower, createdAt, status: "growing", order: 0, steps };
}
test("図鑑（挑戦する）：4つできただけでは載らない", () => equal(goalBloom(stepGoal("h", "gerbera", ["2026-10-03", "2026-11-20", "2026-12-08", "2027-01-15"]), []), null));
test("図鑑（挑戦する）：5つできたら咲く。咲いた日＝5つ目の日、1回だけ", () => {
  const b = goalBloom(stepGoal("h", "gerbera", ["2026-10-03", "2026-11-20", "2026-12-08", "2027-01-15", "2027-02-02"]), []);
  equal([b.firstBloom, b.blooms], ["2027-02-02", ["2027-02-02"]]);
});
test("図鑑（挑戦する）：6段階の日付は作った日と、できた日の古い順。ステップ名もその順", () => {
  const b = goalBloom(stepGoal("h", "gerbera", ["2026-10-03", "2026-12-08", "2026-11-20", "2027-02-02", "2027-01-15"]), []);
  equal(b.stageDates, ["2026-09-20", "2026-10-03", "2026-11-20", "2026-12-08", "2027-01-15", "2027-02-02"]);
  equal(b.stepNames, ["二重跳び3回", "あやとび10回", "二重跳び10回", "ハヤブサ10回", "ハヤブサ1回"]);
});
test("図鑑：毎日つづけると挑戦するの同じ花は、1つの花にまとまる", () => {
  const goals = [g("a", "gerbera"), stepGoal("h", "gerbera", ["2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06", "2026-10-20"])];
  const z = buildZukan(goals, days("a", "2026-10-01", 30));
  equal(z.length, 1);
  equal(z[0].goals.map((x) => x.goal.id), ["h", "a"]); // 咲いた日が古い順（10/20 → 10/30）
});

test("図鑑：日数が変わる目標の6段階の日付は、その目標の日数に合う（花は30回目）", () => {
  const goal = { ...g("a", "gerbera"), randomFrom: 1 };
  const b = goalBloom(goal, days("a", "2026-10-01", 30));
  equal(b.stageDates.slice(1), stageStarts(goal, 1).slice(1).map((n) => addDays("2026-10-01", n - 1)));
  equal(b.stageDates[5], "2026-10-30");
});
