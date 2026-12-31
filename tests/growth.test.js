import { test, equal, throws } from "./test-lib.js";
import { growth, bloomsAt, grewTo, growsOnNextCheck, stageStarts, randomFromFor, STAGE_STARTS } from "../js/growth.js";

test("合計0日＝1周目0日目・種", () => equal(growth(0), { cycle: 1, day: 0, stage: 0 }));
test("合計2日＝種", () => equal(growth(2), { cycle: 1, day: 2, stage: 0 }));
test("合計3日＝芽", () => equal(growth(3).stage, 1));
test("合計6日＝芽、7日＝葉", () => { equal(growth(6).stage, 1); equal(growth(7).stage, 2); });
test("合計13日＝葉、14日＝つぼみ", () => { equal(growth(13).stage, 2); equal(growth(14).stage, 3); });
test("合計20日＝つぼみ、21日＝ふくらんだつぼみ", () => { equal(growth(20).stage, 3); equal(growth(21).stage, 4); });
test("合計29日＝ふくらんだつぼみ、30日＝花", () => { equal(growth(29).stage, 4); equal(growth(30), { cycle: 1, day: 30, stage: 5 }); });
test("合計31日＝2周目1日目・種", () => equal(growth(31), { cycle: 2, day: 1, stage: 0 }));
test("合計45日＝2周目15日目・つぼみ", () => equal(growth(45), { cycle: 2, day: 15, stage: 3 }));
test("合計60日＝2周目30日目・花", () => equal(growth(60), { cycle: 2, day: 30, stage: 5 }));
test("合計61日＝3周目1日目・種", () => equal(growth(61), { cycle: 3, day: 1, stage: 0 }));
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

// ---- 芽・葉・つぼみの日数が周ごとに変わる（2026-12-31 しお） ----
const goal = (id, randomFrom = 1) => ({ id, randomFrom });
const lengths = (s) => s.slice(1).map((n, i) => n - s[i]); // 段階ごとの日数（種・芽・葉・つぼみ・ふくらんだつぼみ）
test("ランダム：種は3日・芽3〜5日・葉とつぼみ5〜9日・花は必ず30日（目標500個×4周）", () => {
  const seen = [new Set(), new Set(), new Set()];
  let bad = 0;
  for (let i = 0; i < 500; i++) for (let c = 1; c <= 4; c++) {
    const s = stageStarts(goal(`g-${i}`), c);
    const [seed, sprout, leaf, bud, swollen] = lengths(s);
    if (seed !== 3 || sprout < 3 || sprout > 5 || leaf < 5 || leaf > 9 || bud < 5 || bud > 9 || swollen < 4 || swollen > 14 || s[5] !== 30) bad++;
    [sprout, leaf, bud].forEach((n, k) => seen[k].add(n));
  }
  equal(bad, 0);
  equal(seen.map((x) => [...x].sort()), [[3, 4, 5], [5, 6, 7, 8, 9], [5, 6, 7, 8, 9]], "幅の中の日数が全部出る");
});
test("ランダム：日数のかたよりがない（どの日数も、平均の8割〜12割の回数で出る）", () => {
  const counts = [{}, {}, {}];
  for (let i = 0; i < 5000; i++) lengths(stageStarts(goal(`id-${i}`), 1)).slice(1, 4).forEach((n, k) => { counts[k][n] = (counts[k][n] ?? 0) + 1; });
  const ok = counts.every((c) => { const v = Object.values(c), avg = 5000 / v.length; return v.every((n) => n > avg * 0.8 && n < avg * 1.2); });
  equal(ok, true);
});
test("ランダム：同じ目標と周なら、いつ計算しても同じ（計算のしかたが変わったら、ここで気づく）", () => {
  equal(stageStarts(goal("g1"), 1), [0, 3, 8, 13, 22, 30]);
  equal(stageStarts(goal("g1"), 2), [0, 3, 7, 12, 19, 30]);
});
test("ランダム：段階は戻らず、育つ日の前の日だけ growsOnNextCheck が true", () => {
  const g = goal("g1"), s = stageStarts(g, 1);
  const grows = [];
  for (let t = 0; t < 30; t++) if (growsOnNextCheck(t, g)) grows.push(t + 1);
  equal(grows, s.slice(1));
  equal(growth(30, g), { cycle: 1, day: 30, stage: 5 });
  equal(growth(31, g), { cycle: 2, day: 1, stage: 0 });
});
test("前からある目標：今の周は前の決まりのまま、次の周から変わる", () => {
  equal([0, 1, 29, 30, 31, 60].map(randomFromFor), [1, 2, 2, 2, 3, 3]);
  equal(stageStarts(goal("g1", 2), 1), STAGE_STARTS);
  equal(stageStarts(goal("g1", 2), 2), stageStarts(goal("g1"), 2));
});
