import { test, equal, throws } from "./test-lib.js";
import { buildExport, parseImport, exportFileName, isDateKey, summarize } from "../js/backup.js";
import { FLOWERS } from "../js/flowers.js";
import { makeSteps, withStepDone } from "../js/steps.js";

const goal = { id: "g1", name: "爪をかまない", icon: "hand", type: "daily", flower: "alstroemeria", createdAt: "2026-12-01", order: 1, status: "growing", randomFrom: 1, planted: [] };
const rec = { id: "g1:2026-12-10", goalId: "g1", date: "2026-12-10", done: true, memo: "" };
const valid = () => buildExport([goal], [rec], new Date(2026, 11, 11, 9));
const text = (obj) => JSON.stringify(obj);

test("書き出して読み込むと、同じ目標と記録に戻る", () => {
  const back = parseImport(text(valid()));
  equal(back.goals, [goal]); equal(back.records, [rec]);
});
test("書き出しに app と version が入っている", () => { const d = valid(); equal([d.app, d.version, d.exportedAt], ["tanemaki", 4, "2026-12-11"]); });
test("ファイル名は tanemaki-日付.json", () => equal(exportFileName(new Date(2026, 11, 11, 0, 30)), "tanemaki-2026-12-11.json"));
test("JSON でないファイルは拒む", () => throws(() => parseImport("こんにちは")));
test("ほかのアプリのファイルは拒む", () => throws(() => parseImport(text({ ...valid(), app: "other" }))));
test("知らない版（5）のファイルは拒む", () => throws(() => parseImport(text({ ...valid(), version: 5 }))));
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

// ---- 版2：挑戦する目標（2026-12-11） ----
const NAMES = ["二重跳び3回", "二重跳び10回", "あやとび10回", "ハヤブサ1回", "ハヤブサ10回"];
const TODAY = "2026-12-11";
const stepGoal = { id: "s1", name: "なわとびハヤブサ", icon: "shoe", type: "steps", flower: "gerbera", createdAt: "2026-12-01", order: 2, status: "growing",
  steps: withStepDone(makeSteps(NAMES), 0, "2026-12-03"), planted: [] };
const withSteps = (g = stepGoal) => ({ ...valid(), goals: [goal, g] });
const sgSteps = (fn) => ({ ...stepGoal, steps: fn(stepGoal.steps.map((s) => ({ ...s }))) });

test("版1 のファイル（今までのもの）もそのまま読める", () => {
  const back = parseImport(text({ ...valid(), version: 1 }), TODAY);
  equal(back.goals, [{ ...goal, randomFrom: 2 }]); equal(back.records, [rec]);
});
test("版1 に挑戦する目標が入っていたら拒む（版1 にはない型）", () => throws(() => parseImport(text({ ...withSteps(), version: 1 }), TODAY)));
test("挑戦する目標：書き出して読み込むと、ステップとできた日が同じに戻る", () => {
  const back = parseImport(text(withSteps()), TODAY);
  equal(back.goals[1], stepGoal);
});
test("挑戦する目標：ステップが4つ・6つ・ないものは拒む", () => {
  throws(() => parseImport(text(withSteps(sgSteps((s) => s.slice(0, 4)))), TODAY));
  throws(() => parseImport(text(withSteps(sgSteps((s) => [...s, { name: "x", doneOn: null }]))), TODAY));
  const noSteps = { ...stepGoal }; delete noSteps.steps;
  throws(() => parseImport(text(withSteps(noSteps)), TODAY));
});
test("挑戦する目標：ステップの名前が空・31文字は拒む", () => {
  throws(() => parseImport(text(withSteps(sgSteps((s) => { s[2].name = " "; return s; }))), TODAY));
  throws(() => parseImport(text(withSteps(sgSteps((s) => { s[2].name = "あ".repeat(31); return s; }))), TODAY));
});
test("挑戦する目標：できた日が作った日より前・未来・ありえない日なら拒む", () => {
  throws(() => parseImport(text(withSteps(sgSteps((s) => { s[1].doneOn = "2026-11-30"; return s; }))), TODAY));
  throws(() => parseImport(text(withSteps(sgSteps((s) => { s[1].doneOn = "2026-12-12"; return s; }))), TODAY));
  throws(() => parseImport(text(withSteps(sgSteps((s) => { s[1].doneOn = "2026-02-30"; return s; }))), TODAY));
});
test("挑戦する目標：できた日が作った日・今日ちょうどならよい", () => {
  const back = parseImport(text(withSteps(sgSteps((s) => { s[1].doneOn = "2026-12-01"; s[2].doneOn = TODAY; return s; }))), TODAY);
  equal([back.goals[1].steps[1].doneOn, back.goals[1].steps[2].doneOn], ["2026-12-01", TODAY]);
});
test("挑戦する目標：ステップの知らない項目は捨てる", () => {
  const back = parseImport(text(withSteps(sgSteps((s) => { s[0].evil = "<img>"; return s; }))), TODAY);
  equal(Object.keys(back.goals[1].steps[0]), ["name", "doneOn"]);
});
test("挑戦する目標に✓の記録がついていたら拒む", () => {
  const bad = { ...withSteps(), records: [rec, { id: "s1:2026-12-10", goalId: "s1", date: "2026-12-10", done: true, memo: "" }] };
  throws(() => parseImport(text(bad), TODAY));
});
test("毎日つづける目標に steps がついていても捨てる", () => {
  const back = parseImport(text({ ...valid(), goals: [{ ...goal, steps: stepGoal.steps }] }), TODAY);
  equal(Object.keys(back.goals[0]).includes("steps"), false);
});
test("知らない型は拒む", () => throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, type: "weekly" }] }), TODAY)));

// 読み込みの確認で見せる数（ChatGPT の改善提案 2026-12-12：「記録2日分」が実は件数だった）
test("✓は日数ではなく件数で数え、最後に記録した日を出す", () => {
  const g2 = { ...goal, id: "g2" };
  const recs = [rec, { ...rec, id: "g2:2026-12-10", goalId: "g2" }, { ...rec, id: "g1:2026-12-08", date: "2026-12-08" }];
  const s = summarize({ goals: [goal, g2], records: recs });
  equal(s.goals, 2); equal(s.checks, 3); equal(s.steps, 0); equal(s.latest, "2026-12-10");
});
test("挑戦する目標のできたステップも数え、最後の日に含める", () => {
  const sg = { ...goal, id: "s1", type: "steps", steps: withStepDone(makeSteps(["a", "b", "c", "d", "e"]), 0, "2026-12-11") };
  const s = summarize({ goals: [goal, sg], records: [rec] });
  equal(s.checks, 1); equal(s.steps, 1); equal(s.latest, "2026-12-11");
});
test("記録がないときは最後の日なし", () => equal(summarize({ goals: [], records: [] }).latest, null));

// ---- 版3：花壇（2026-12-21） ----
const days = (n, from = "2026-11-01") => Array.from({ length: n }, (_, i) => {
  const d = new Date(2026, 10, 1 + i, 12); const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { id: `g1:${date}`, goalId: "g1", date, done: true, memo: "" };
});
const oldGoal = { ...goal, createdAt: "2026-11-01" };
test("版3：植えた日と「おわった」状態が、書き出して読み込むと同じに戻る", () => {
  const g = { ...oldGoal, status: "done", planted: [{ on: "2026-11-30", x: 120.5, y: 80 }, { on: "2026-12-01", x: null, y: null }] };
  const back = parseImport(text({ ...valid(), goals: [g], records: days(30) }), "2026-12-21");
  equal(back.goals[0], g);
});
test("版3：植えた花がない・日付でない・未来・作った日より前・古い順でないものは拒む", () => {
  const T = "2026-12-21";
  const bad = (planted) => throws(() => parseImport(text({ ...valid(), goals: [{ ...oldGoal, planted }], records: [] }), T));
  const at = (on) => ({ on, x: 10, y: 10 });
  bad(undefined); bad("2026-12-01"); bad(["2026-12-01"]); bad([at("2026-13-01")]); bad([at("2026-12-22")]); bad([at("2026-10-31")]); bad([at("2026-12-10"), at("2026-12-01")]);
});
test("版3：場所が花壇の外・数でない・片方だけ null のものは拒む", () => {
  const T = "2026-12-21";
  const bad = (x, y) => throws(() => parseImport(text({ ...valid(), goals: [{ ...oldGoal, planted: [{ on: "2026-12-01", x, y }] }], records: [] }), T));
  bad(-1, 10); bad(361, 10); bad(10, 5001); bad("10", 10); bad(10, null);
});
test("版3：植えた花の知らない項目は捨てる", () => {
  const back = parseImport(text({ ...valid(), goals: [{ ...oldGoal, planted: [{ on: "2026-12-01", x: 1, y: 2, evil: "<img>" }] }], records: [] }), "2026-12-21");
  equal(back.goals[0].planted, [{ on: "2026-12-01", x: 1, y: 2 }]);
});
test("版3：挑戦する目標の植えた日は1つまで", () => {
  throws(() => parseImport(text(withSteps({ ...stepGoal, planted: [{ on: "2026-12-05", x: 1, y: 1 }, { on: "2026-12-06", x: 1, y: 1 }] })), TODAY));
});
test("版3：知らない状態は拒む・版2の collected は育成中として読む", () => {
  throws(() => parseImport(text({ ...valid(), goals: [{ ...goal, status: "collected" }] }), TODAY));
  equal(parseImport(text({ ...valid(), version: 2, goals: [{ ...goal, status: "collected" }] }), TODAY).goals[0].status, "growing");
  throws(() => parseImport(text({ ...valid(), version: 2, goals: [{ ...goal, status: "done" }] }), TODAY));
});
test("版2 のファイル：次の周へ進んだ花は咲いた日に植えたことにする（今咲いている花は植えない）", () => {
  const T = "2026-12-21";
  const v2 = (n) => parseImport(text({ ...valid(), version: 2, goals: [{ ...oldGoal, planted: [{ on: "2026-11-02" }] }], records: days(n) }), T).goals[0].planted.map((p) => p.on);
  equal(v2(29), []); equal(v2(30), []); equal(v2(31), ["2026-11-30"]); equal(v2(51), ["2026-11-30"]);
});

// ---- 読み込みを今のアプリに合わせる（2026-12-29） ----
test("おわった目標と花壇の花も数える", () => {
  const ended = { ...oldGoal, id: "g9", status: "done", planted: [{ on: "2026-11-30", x: 1, y: 1 }, { on: "2026-12-01", x: 2, y: 2 }] };
  const s = summarize({ goals: [goal, ended], records: [] });
  equal([s.goals, s.ended, s.planted], [2, 1, 2]);
});
test("書き出した日と版を返す。書き出した日がおかしい・未来なら null（読み込みは止めない）", () => {
  const read = (exportedAt) => parseImport(text({ ...valid(), exportedAt }), TODAY).exportedAt;
  equal(parseImport(text(valid()), TODAY).version, 4);
  equal(read("2026-12-11"), "2026-12-11"); equal(read("2026-12-12"), null); equal(read("きのう"), null); equal(read(undefined), null);
});
test("5種類の花×2つのタイプ×育成中とおわった目標が、書き出して読み込むと全部同じに戻る", () => {
  const goals = FLOWERS.flatMap((f, i) => ["growing", "done"].flatMap((status) => [
    { ...oldGoal, id: `d-${f.key}-${status}`, flower: f.key, order: i, status, planted: status === "done" ? [{ on: "2026-11-30", x: 100, y: 50.5 }] : [] },
    { ...stepGoal, id: `s-${f.key}-${status}`, flower: f.key, order: i, status, planted: status === "done" ? [{ on: "2026-12-05", x: 0, y: 5000 }] : [] },
  ]));
  const records = goals.filter((g) => g.type === "daily").flatMap((g) => days(30).map((r) => ({ ...r, id: `${g.id}:${r.date}`, goalId: g.id })));
  const back = parseImport(text(buildExport(goals, records, new Date(2026, 11, 11))), TODAY);
  equal(back.goals, goals); equal(back.records, records);
});

// ---- 版4：芽・葉・つぼみの日数が周ごとに変わる（2026-12-31） ----
test("版3 までのファイル：今の周は前の決まりのまま、次の周から変わる（合計0日なら1周目から）", () => {
  const from = (version, n) => parseImport(text({ ...valid(), version, goals: [oldGoal], records: days(n) }), "2026-12-31").goals[0].randomFrom;
  equal([from(3, 0), from(3, 1), from(3, 30), from(3, 31), from(1, 45)], [1, 2, 2, 3, 3]);
});
test("版4：randomFrom がそのまま戻る・ない／0／小数／文字は拒む", () => {
  const read = (randomFrom) => parseImport(text({ ...valid(), goals: [{ ...goal, randomFrom }] }), TODAY).goals[0].randomFrom;
  equal(read(3), 3);
  for (const bad of [undefined, 0, 1.5, "1", 10001]) throws(() => read(bad));
});
test("版4：挑戦する目標には randomFrom を持たせない", () => {
  equal("randomFrom" in parseImport(text(withSteps({ ...stepGoal, randomFrom: 1 })), TODAY).goals[1], false);
});
