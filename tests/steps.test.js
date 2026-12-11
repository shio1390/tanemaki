import { test, equal } from "./test-lib.js";
import { validateStepNames, makeSteps, renameSteps, stepsDone, withStepDone, nextStep, doneInOrder, STEP_COUNT } from "../js/steps.js";
import { growth } from "../js/growth.js";

const NAMES = ["二重跳び3回", "二重跳び10回", "あやとび10回", "ハヤブサ1回", "ハヤブサ10回"];

test("ステップ：5つそろっていれば問題なし", () => equal(validateStepNames(NAMES), null));
test("ステップ：4つ・6つ・配列でないものはだめ", () => {
  equal(validateStepNames(NAMES.slice(0, 4)) !== null, true);
  equal(validateStepNames([...NAMES, "もう1つ"]) !== null, true);
  equal(validateStepNames("二重跳び") !== null, true);
});
test("ステップ：空・空白だけ・31文字はだめ（何番目かを伝える）", () => {
  equal(validateStepNames(["", ...NAMES.slice(1)]), "1つ目のステップを書いてください");
  equal(validateStepNames([...NAMES.slice(0, 2), "  ", ...NAMES.slice(3)]), "3つ目のステップを書いてください");
  equal(validateStepNames([...NAMES.slice(0, 4), "あ".repeat(31)]) !== null, true);
  equal(validateStepNames([...NAMES.slice(0, 4), "あ".repeat(30)]), null);
});
test("ステップ：作ったばかりは全部まだ（前後の空白は取る）", () => {
  const s = makeSteps([" 二重跳び3回 ", ...NAMES.slice(1)]);
  equal(s[0], { name: "二重跳び3回", doneOn: null }); equal(s.length, STEP_COUNT); equal(stepsDone(s), 0);
});
test("ステップ：できた数＝絵の段階（0＝種 … 5＝花）", () => {
  let s = makeSteps(NAMES);
  s = withStepDone(s, 0, "2026-10-03");
  equal(stepsDone(s), 1);
  s = withStepDone(s, 2, "2026-10-05"); // 順番を飛ばしてもよい
  equal(stepsDone(s), 2);
  for (let i = 0; i < 5; i++) s = withStepDone(s, i, "2026-11-01");
  equal(stepsDone(s), 5);
});
test("ステップ：取り消すと段階が1つ戻る", () => {
  const s = withStepDone(withStepDone(makeSteps(NAMES), 0, "2026-10-03"), 1, "2026-10-04");
  equal(stepsDone(withStepDone(s, 1, null)), 1);
});
test("ステップ：元の配列は変えない", () => {
  const s = makeSteps(NAMES);
  withStepDone(s, 0, "2026-10-03");
  equal(s[0].doneOn, null);
});
test("ステップ：ない番号はエラー", () => {
  let ok = false;
  try { withStepDone(makeSteps(NAMES), 5, "2026-10-03"); } catch { ok = true; }
  equal(ok, true);
});
test("ステップ：その日までにできた数（カレンダー用）", () => {
  const s = withStepDone(withStepDone(makeSteps(NAMES), 0, "2026-10-03"), 1, "2026-10-10");
  equal([stepsDone(s, "2026-10-02"), stepsDone(s, "2026-10-03"), stepsDone(s, "2026-10-09"), stepsDone(s, "2026-10-10")], [0, 1, 1, 2]);
});
test("ステップ：次のステップは、並びが一番前のまだのもの。全部できたら null", () => {
  let s = withStepDone(makeSteps(NAMES), 0, "2026-10-03");
  s = withStepDone(s, 2, "2026-10-05");
  equal(nextStep(s).name, "二重跳び10回");
  for (let i = 0; i < 5; i++) s = withStepDone(s, i, "2026-11-01");
  equal(nextStep(s), null);
});
test("ステップ：名前を変えても、できた日は残る", () => {
  const s = renameSteps(withStepDone(makeSteps(NAMES), 0, "2026-10-03"), ["二重跳び5回", ...NAMES.slice(1)]);
  equal(s[0], { name: "二重跳び5回", doneOn: "2026-10-03" });
});
test("ステップ：できた順は日付の古い順（同じ日なら並びの順）", () => {
  let s = makeSteps(NAMES);
  s = withStepDone(s, 3, "2026-10-01");
  s = withStepDone(s, 0, "2026-10-05");
  s = withStepDone(s, 1, "2026-10-05");
  equal(doneInOrder(s).map((x) => x.name), ["ハヤブサ1回", "二重跳び3回", "二重跳び10回"]);
});
test("ステップ：段階の数は毎日つづけると同じ6つ（種＋5つ）", () => equal(growth(30).stage, STEP_COUNT));
