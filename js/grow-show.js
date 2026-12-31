// 育つ瞬間の大きな演出。
// ホームの✓・カレンダーのマス・挑戦する目標のステップで、絵が次の段階へ育ったときだけ、
// 画面いっぱいに絵を大きく出して「前の段階の絵 → 新しい段階の絵」とゆっくり育つ様子を見せる（シルエットは挟まない。2026-12-15 しお）。
// 新しい段階の絵が出るときに、絵の下に「合計 7 日」のように育ったあとの数を出す（前の数は出さない。2026-12-15 しお）。
// 褒める言葉は出さない約束なので、出すのは絵と数だけ（docs/design.md「育つ瞬間の演出」）。
// 後ろの色のにじみは、花が咲いたときだけ。葉やつぼみは、色がつくと絵がぼんやりするので白い紙のまま（2026-12-15 しお）。
//
// 順番：演出が出ているあいだは、下のホームやカレンダーの絵を描き直さない。
// 演出が消えてから描き直し、そこで絵が新しい段階に変わる（2026-12-15 しお「アニメーションのあとで絵が変わる順番」）。
// 画面のどこかを押すと、すぐ閉じる。押さなくても約5秒で消える。
import { el } from "./dom.js";
import { stageImage, STAGES } from "./flowers.js";
import { growth, grewTo } from "./growth.js";

const SHOW_MS = 5000; // 出しておく長さ（css の動きの長さ 5s と合わせる）
const FADE_MS = 700; // 消えるときの長さ（css の gs-out と合わせる）
const WAIT_IMAGES_MS = 700; // 絵の読み込みを待つ最大の時間。遅いときは待たずに出す

// 演出のあいだ、描き直しを待たせる仕組み
let holding = false;
let pendingRender = null;
let arrivedKey = null; // 演出のあと、描き直した画面で「絵が変わった」ことを小さく見せる目標（1回だけ）

/**
 * 画面の描き直し。演出のあいだは待たせ、演出が消えたら1回だけ描き直す
 * @param {() => void} render 描き直しの関数
 */
export function renderUnlessGrowing(render) {
  if (holding) pendingRender = render;
  else render();
}

/** 描き直しのときに1回だけ true を返す：この目標の絵が、演出のあとに変わったところ */
export function takeArrived(goalId) {
  if (arrivedKey !== goalId) return false;
  arrivedKey = null;
  return true;
}

/**
 * ✓を押した瞬間に呼ぶ。絵を先に読み込み、描き直しを待たせはじめる
 * （保存より先に呼ぶこと。保存が終わるとすぐ描き直しが起きるため）
 * @param {{ after: number, prefix: string, suffix: string }} count 絵の下に出す、育ったあとの数（例：合計 7 日）
 * @returns {{ show: () => Promise<void>, cancel: () => void }} 保存できたら show、失敗したら cancel
 */
export function prepareGrowth(goalId, flowerKey, from, to, count) {
  holding = true;
  const srcs = [stageImage(flowerKey, from, false), stageImage(flowerKey, to, false)];
  const loading = Promise.all(srcs.map((src) => {
    const img = new Image();
    img.src = src;
    return img.decode().catch(() => {}); // 読めなくても演出は出す
  }));
  const timeout = new Promise((resolve) => setTimeout(resolve, WAIT_IMAGES_MS));
  return {
    show: async () => {
      await Promise.race([loading, timeout]);
      showGrowth(goalId, flowerKey, from, to, count);
    },
    cancel: release,
  };
}

/**
 * 毎日つづける目標の✓を押した瞬間に呼ぶ（ホームの✓とカレンダーのマスで共通）。
 * この✓で次の段階へ育つときだけ prepareGrowth して返す。育たないとき・✓を外すときは null
 * 例：合計6日（芽）で✓をつける → 7日で葉に育つので、演出の用意を返す
 * @param {{ id: string, flower: string }} goal 目標
 * @param {number} before ✓を押す前の合計日数
 * @param {boolean} unchecking ✓を外すときは true（育たないので演出は出さない）
 */
export function prepareCheckGrowth(goal, before, unchecking) {
  const to = unchecking ? null : grewTo(before, before + 1, goal);
  if (to === null) return null;
  return prepareGrowth(goal.id, goal.flower, growth(before, goal).stage, to, { after: before + 1, prefix: "合計 ", suffix: " 日" });
}

/** 描き直しの待ちをやめて、待っていた描き直しをする */
function release() {
  holding = false;
  const render = pendingRender;
  pendingRender = null;
  render?.();
}

/** 演出を出す。from・to は段階（0＝種〜5＝花） */
function showGrowth(goalId, flowerKey, from, to, count) {
  document.querySelector(".grow-show")?.remove(); // 続けて押したときは前のものを消す
  const bloomed = to === STAGES.length - 1;
  // 数は計算した値だけを textContent で入れる（el() の中身は文字として入る）
  const img = (cls, src) => el("img", { class: `gs-art ${cls}`, src, alt: "", width: 600, height: 600, draggable: "false" });
  const layer = el("div", {
    class: `grow-show${bloomed ? " bloomed" : ""}`, "data-flower": flowerKey,
    onclick: () => close(),
  },
    el("div", { class: "gs-stage", "aria-hidden": "true" },
      bloomed ? el("span", { class: "gs-glow" }) : null,
      img("gs-old", stageImage(flowerKey, from, false)),
      img("gs-new", stageImage(flowerKey, to, false)),
    ),
    el("p", { class: "gs-count gs-new", "aria-hidden": "true" }, count.prefix, el("strong", {}, String(count.after)), count.suffix),
    // 画面の読み上げ（VoiceOver）にだけ伝える。花の名前は出さない約束なので、段階の名前だけ
    el("p", { class: "visually-hidden", role: "status" }, bloomed ? "花が咲きました" : `${STAGES[to].name}に育ちました`),
  );
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    layer.classList.add("closing");
    setTimeout(() => {
      layer.remove();
      arrivedKey = goalId;
      release(); // ここで下の画面を描き直す → 絵が新しい段階に変わる
    }, FADE_MS);
  }
  setTimeout(close, SHOW_MS);
  document.body.appendChild(layer);
}
