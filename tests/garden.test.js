import { test, equal } from "./test-lib.js";
import { bloomCount, canPlant, gardenFlowers, legacyPlanted, layoutGarden, placeGarden, clampSpot, repeatScale, GARDEN_MIN_HEIGHT, GARDEN_STEP } from "../js/garden.js";
import { makeSteps, withStepDone } from "../js/steps.js";

// 合計 n 日の✓（11/1 から毎日）
function recs(goalId, n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(2026, 10, 1 + i, 12);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { id: `${goalId}:${date}`, goalId, date, done: true, memo: "" };
  });
}
const P = (on, x = 100, y = 100) => ({ on, x, y });
const daily = (planted = [], status = "growing") => ({ id: "d", type: "daily", flower: "gerbera", createdAt: "2026-11-01", status, planted: planted.map((on) => P(on)) });
const steps = (n, planted = [], status = "growing") => {
  let s = makeSteps(["a", "b", "c", "d", "e"]);
  for (let i = 0; i < n; i++) s = withStepDone(s, i, `2026-12-0${i + 1}`);
  return { id: "s", type: "steps", flower: "sweetpea", createdAt: "2026-11-30", status, planted: planted.map((on) => P(on)), steps: s };
};

test("咲いた回数：毎日つづけるは30日ごと、挑戦するは5つで1回", () => {
  equal([29, 30, 59, 60].map((n) => bloomCount(daily(), recs("d", n))), [0, 1, 1, 2]);
  equal([bloomCount(steps(4), []), bloomCount(steps(5), [])], [0, 1]);
});
test("植えられるのは、咲いた回数より植えた数が少ないとき", () => {
  equal(canPlant(daily(), recs("d", 29)), false);
  equal(canPlant(daily(), recs("d", 30)), true);
  equal(canPlant(daily(["2026-11-30"]), recs("d", 30)), false);
  equal(canPlant(daily(["2026-11-30"]), recs("d", 60)), true);
  equal(canPlant(steps(5), []), true);
  equal(canPlant(steps(5, ["2026-12-06"]), []), false);
});
test("おわった目標には植えるを出さない", () => equal(canPlant(daily([], "done"), recs("d", 30)), false));
test("植えた日がない古い目標（planted なし）も、咲いていれば植えられる", () => {
  const g = daily(); delete g.planted;
  equal(canPlant(g, recs("d", 30)), true);
});
test("花壇の花：1回植えた＝1本。植えた日が古い順、同じ日なら目標を作った順", () => {
  const a = { id: "a", flower: "gerbera", planted: [P("2026-12-10", 50, 60), P("2026-12-20", null, null)] };
  const b = { id: "b", flower: "sunflower", planted: [P("2026-12-10")] };
  const c = { id: "c", flower: "sweetpea", planted: [] };
  equal(gardenFlowers([a, b, c]).map((f) => f.key), ["a:0", "b:0", "a:1"]);
  equal(gardenFlowers([a, b, c]).map((f) => f.flower), ["gerbera", "sunflower", "gerbera"]);
  equal(gardenFlowers([a, b, c]).map((f) => f.spot), [{ x: 50, y: 60 }, { x: 100, y: 100 }, null]);
  equal(gardenFlowers([a, b, c]).map((f) => f.n), [0, 0, 1]);
});
test("古い目標：次の周へ進んだ花だけ咲いた日に植えたことにする", () => {
  const on = (n) => legacyPlanted(daily(), recs("d", n)).map((p) => p.on);
  equal(on(30), []); equal(on(31), ["2026-11-30"]); equal(on(60), ["2026-11-30"]); equal(on(61), ["2026-11-30", "2026-12-30"]);
  equal(legacyPlanted(daily(), recs("d", 31))[0], { on: "2026-11-30", x: null, y: null }, "場所はなし");
  equal(legacyPlanted(steps(5), []), []);
});
test("並べ方：花壇の幅からはみ出さず、植えた数だけ場所がある", () => {
  const items = [96, 130, 77, 96, 82, 130, 96, 77, 82, 96].map((size) => ({ size }));
  const { positions, height } = layoutGarden(items, 360);
  equal(positions.length, 10);
  equal(positions.every((p) => p.x >= 0 && p.x + p.size <= 360 && p.y >= 0), true);
  equal(height > 0, true);
  equal(JSON.stringify(layoutGarden(items, 360)), JSON.stringify({ positions, height }), "毎回同じ場所");
});
test("並べ方：花がないときは高さ0", () => equal(layoutGarden([], 360), { positions: [], height: 0 }));

test("2回目・3回目に植えた花は大きく（4回目からは同じ）", () => equal([0, 1, 2, 3, 9].map(repeatScale), [1, 1.2, 1.35, 1.5, 1.5]));
test("場所：自分で選んだ花は押した場所が絵の真ん中、ない花は自動で並べる", () => {
  const { positions } = placeGarden([{ size: 100, spot: { x: 200, y: 150 } }, { size: 80, spot: null }]);
  equal(positions[0], { x: 150, y: 100, size: 100 });
  equal(positions[1].size, 80);
});
test("花壇の高さ：最小450pt。下まで植えたら、いちばん下の花の下に140pt以上空けて、レンガ5個（112.5pt）ずつ広げる", () => {
  equal(placeGarden([]).height, GARDEN_MIN_HEIGHT);
  equal(placeGarden([{ size: 100, spot: { x: 100, y: 260 } }]).height, 450, "310+140 はちょうど450");
  equal(placeGarden([{ size: 100, spot: { x: 100, y: 261 } }]).height, 562.5);
  equal(placeGarden([{ size: 100, spot: { x: 100, y: 400 } }]).height, 675);
  equal(placeGarden([{ size: 100, spot: { x: 100, y: 900 } }]).height % GARDEN_STEP, 0);
});
test("重なり順：奥（上）の花から描き、手前（下）の花ほどあと", () => {
  const { order } = placeGarden([{ size: 100, spot: { x: 100, y: 300 } }, { size: 100, spot: { x: 100, y: 100 } }]);
  equal(order, [1, 0]);
});
test("押した場所を花壇の中に収める（はしは絵の3割まで）", () => {
  equal(clampSpot(-20, -5, 100, 440), { x: 30, y: 30 });
  equal(clampSpot(400, 500, 100, 440), { x: 330, y: 410 });
  equal(clampSpot(123.456, 200, 100, 440), { x: 123.5, y: 200 });
});
