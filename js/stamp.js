// スタンプ（カレンダーのマスと、ホームの7日の行に出す小さな印）。
// その日の段階のシルエットを、花ごとの小さな絵（assets/flowers/<花>/stamp/）で出す。
// 小さな絵は tools/stamps/make_stamps.py で、シルエットの絵のある部分だけを切り出して作る。
import { el } from "./dom.js";
import { STAGES } from "./flowers.js";

/** スタンプの絵の場所 */
export function stampImage(flowerKey, stageIndex) {
  return `assets/flowers/${flowerKey}/stamp/${STAGES[stageIndex].file}.webp`;
}

/**
 * スタンプの要素。読み上げ用の名前は、外側のボタンなどで付ける
 * @param {string} flowerKey 花の key
 * @param {number} stageIndex 0〜5
 */
export function stamp(flowerKey, stageIndex) {
  // 6段階すべて、その花のシルエット（2026-12-11 しお決定：B案。大きさは花がいちばん大きく、種に向かって段々小さく。make_stamps.py の SCALE）
  return el("img", { class: "stamp pic", src: stampImage(flowerKey, stageIndex), alt: "", width: 30, height: 30 });
}
