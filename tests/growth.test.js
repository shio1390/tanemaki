import { test, equal, throws } from "./test-lib.js";
import { growth, bloomsAt, grewTo, growsOnNextCheck } from "../js/growth.js";

test("合計0日＝1周目0日目・種", () => equal(growth(0), { cycle: 1, day: 0, stage: 0, daysToNext: 3 }));
test("合計2日＝種（芽まであと1日）", () => equal(growth(2), { cycle: 1, day: 2, stage: 0, daysToNext: 1 }));
test("合計3日＝芽", () => equal(growth(3).stage, 1));
test("合計6日＝芽、7日＝葉", () => { equal(growth(6).stage, 1); equal(growth(7).stage, 2); });
test("合計13日＝葉、14日＝つぼみ", () => { equal(growth(13).stage, 2); equal(growth(14).stage, 3); });
test("合計20日＝つぼみ、21日＝ふくらんだつぼみ", () => { equal(growth(20).stage, 3); equal(growth(21).stage, 4); });
test("合計29日＝ふくらんだつぼみ、30日＝花", () => { equal(growth(29).stage, 4); equal(growth(30), { cycle: 1, day: 30, stage: 5, daysToNext: null }); });
test("合計31日＝2周目1日目・種", () => equal(growth(31), { cycle: 2, day: 1, stage: 0, daysToNext: 2 }));
test("合計45日＝2周目15日目・つぼみ", () => equal(growth(45), { cycle: 2, day: 15, stage: 3, daysToNext: 6 }));
test("合計60日＝2周目30日目・花", () => equal(growth(60), { cycle: 2, day: 30, stage: 5, daysToNext: null }));
test("合計61日＝3周目1日目・種", () => equal(growth(61), { cycle: 3, day: 1, stage: 0, daysToNext: 2 }));
test("マイナスや小数はエラー", () => { throws(() => growth(-1)); throws(() => growth(1.5)); throws(() => growth("3")); });
test("bloomsAt：合計30日・60日で咲く、29日・31日・0日は咲かない", () => {
  equal([30, 60, 29, 31, 0].map(bloomsAt), [true, true, false, false, false]);
});
test("grewTo：段階が上がったときだけ新しい段階、ほかは null", () => {
  equal(grewTo(2, 3), 1);    // 種 → 芽
  equal(grewTo(29, 30), 5);  // ふくらんだつぼみ → 花
  equal(grewTo(3, 4), null); // 芽のまま
  equal(grewTo(30, 31), null); // 花 → 次の周の種（育ったのではない）
  equal(grewTo(3, 2), null); // ✓を外した
  equal(grewTo(0, 1), null); // 最初の✓は種のまま
});
test("growsOnNextCheck：次の✓で育つ日だけ true（6→7日で葉、29→30日で花）", () => {
  equal([2, 6, 13, 20, 29].map(growsOnNextCheck), [true, true, true, true, true]);
  equal([0, 3, 7, 30, 31].map(growsOnNextCheck), [false, false, false, false, false]);
});
