// 花壇の画面（2026-12-21 しお決定。くわしくは docs/requirements.md「花壇」）。
// 植えた花を、自分で選んだ場所に並べる（花壇ができる前の花は、植えた順に自動で並べる）。花の名前は出さない（花の名前は図鑑の中だけ）。
// ・植えるとき：ホームの「花壇に植える」→ この画面が開き、植える花がうすく出る → 指で動かす（花壇のほかの場所を押してもそこへ移る）→ もう一度その花を押すと植わる（2026-12-21 しお）
// ・植えかえ：花を押す → 札の「植えかえる」→ 同じように動かして、もう一度押す
// 指で引きずれるのは、うすい花の上だけ（touch-action: none）。ほかの場所を指でなぞると、ふつうに画面がスクロールする
import { el } from "./dom.js";
import { formatJa } from "./date.js";
import { goalIcon } from "./icons.js";
import { findFlower, gardenImage } from "./flowers.js";
import { listGoals, findGoal, plantFlower, movePlant } from "./store.js";
import { gardenFlowers, placeGarden, clampSpot, repeatScale, GARDEN_WIDTH } from "./garden.js";

// 押せる場所の最小（花壇の中の pt）。レンガの枠のぶん、幅390pt の iPhone では花壇が約0.91倍に縮むので、画面で 44pt になるように 49 にする
const MIN_HIT = 49;

// 今の操作。null＝見るだけ／{ kind: "plant", goalId, end, spot }＝植える場所を選んでいる／{ kind: "move", goalId, n, spot }＝植えかえる場所を選んでいる
// spot＝うすく出している花の真ん中（pt）。null なら最初の場所に出す
let mode = null;
// 押して札を出している花の key（なければ null）
let selected = null;

const rerender = () => document.dispatchEvent(new Event("tanemaki:rerender"));

/** ホームから：花壇を開いて、植える場所を選んでもらう。end＝植えたらおわりにするか */
export function startPlanting(goalId, end) {
  mode = { kind: "plant", goalId, end, spot: null };
  selected = null;
  if (location.hash === "#/garden") rerender();
  else location.hash = "#/garden";
}

/** ほかの画面へ移ったら、場所を選んでいる途中のことは忘れる */
export function cancelGardenMode() {
  mode = null;
  selected = null;
}

/** 花壇で出す絵の一覧（先読み用。植えた花の種類ごとに葉と花の2枚） */
export function gardenImages() {
  const kinds = new Set(gardenFlowers(listGoals()).map((f) => f.flower));
  return [...kinds].flatMap((k) => [gardenImage(k, "leaf"), gardenImage(k, "flower")]);
}

export function renderGarden() {
  const flowers = gardenFlowers(listGoals());
  // 植える花：目標が見つからない（消した）ときは、選ぶのをやめる
  const planting = mode?.kind === "plant" ? findGoal(mode.goalId) : null;
  if (mode?.kind === "plant" && !planting) mode = null;
  const picked = mode ? null : flowers.find((f) => f.key === selected) ?? null;
  if (!picked) selected = null;
  const moving = mode?.kind === "move" ? flowers.find((f) => f.goal.id === mode.goalId && f.n === mode.n) ?? null : null;
  if (mode?.kind === "move" && !moving) mode = null;

  // 大きさ：花の種類ごとの大きさ（flowers.js の gardenSize）× 同じ目標の何回目か（2回目からは大きく）
  const sizeOf = (flowerKey, n) => findFlower(flowerKey).gardenSize * repeatScale(n);
  const { positions, height, order } = placeGarden(flowers.map((f) => ({ size: sizeOf(f.flower, f.n), spot: f.spot })));

  // 位置と大きさは花壇の幅・高さに対する % で置く（CSP で style 属性は止まるので、element.style で入れる）
  const place = (node, p) => {
    node.style.left = `${(p.x / GARDEN_WIDTH) * 100}%`;
    node.style.top = `${(p.y / height) * 100}%`;
    node.style.width = `${(p.size / GARDEN_WIDTH) * 100}%`;
    return node;
  };
  // 葉を全部下に、花を全部上に。それぞれ奥（上）の花から描く。植えかえ中の花はうすく
  const layer = (name) => order.map((i) => {
    const f = flowers[i];
    return place(el("img", { class: `g-${name}${f === moving ? " lifting" : ""}`, src: gardenImage(f.flower, name), alt: "", width: 400, height: 400 }), positions[i]);
  });
  // 押せる場所：花の真ん中あたり（絵の半分の大きさ。小さい花でも 44pt 以上）。場所を選んでいるあいだは出さない（花の上にも植えられるように）
  const hits = mode ? [] : order.map((i) => {
    const f = flowers[i];
    const p = positions[i];
    const hit = Math.max(MIN_HIT, p.size * 0.5);
    const btn = el("button", {
      type: "button", class: "g-hit", "aria-pressed": String(f === picked), "aria-label": `${f.goal.name}の花（${formatJa(f.plantedOn)}に植えた）`,
      onclick: () => { selected = f === picked ? null : f.key; rerender(); }, // もう一度押すと札を閉じる
    });
    return place(btn, { x: p.x + (p.size - hit) / 2, y: p.y + p.size * 0.45 - hit / 2, size: hit });
  });

  // 押した花の目印：花のうしろに、うっすら山吹色のにじみ（葉の上・花の下に置く。葉より下だと、ぎっしり植えたときに葉にかくれて見えないため）
  const glow = picked ? place(el("span", { class: "g-glow", "aria-hidden": "true" }), positions[flowers.indexOf(picked)]) : null;
  const bed = el("div", { class: `garden${mode ? " picking" : ""}` }, layer("leaf"), glow, layer("flower"), hits);
  bed.style.aspectRatio = `${GARDEN_WIDTH} / ${height}`;
  if (mode) {
    const flowerKey = planting ? planting.flower : moving.flower;
    const size = planting ? sizeOf(planting.flower, planting.planted.length) : sizeOf(moving.flower, moving.n);
    // 最初の場所：植えかえは今の場所。植えるときは、植わっている花のすぐ下の真ん中（ほかの花に重ならず、見つけやすいように）
    const first = !mode.spot;
    if (first) {
      const now = moving ? positions[flowers.indexOf(moving)] : null;
      const below = flowers.length ? Math.max(...positions.map((p) => p.y + p.size)) + size * 0.3 : 180;
      mode.spot = clampSpot(now ? now.x + now.size / 2 : GARDEN_WIDTH / 2, now ? now.y + now.size / 2 : below, size, height);
    }
    const ghost = ghostFlower(bed, flowerKey, size, height, place);
    bed.appendChild(ghost);
    // 花がたくさん植わって花壇が長いときも、うすい花が画面に見えるように
    if (first) requestAnimationFrame(() => ghost.scrollIntoView({ block: "nearest" }));
  }
  return el("div", {},
    el("header", { class: "page-head" }, el("h1", {}, "花壇")),
    mode ? pickBar(planting, moving) : null,
    !mode && flowers.length === 0
      ? el("p", { class: "garden-note" }, "咲いた花を植えると、ここに並びます。", el("br"), "ホームで花が咲いたら、右上の印から植えられます。")
      : null,
    el("section", { class: `garden-wrap${picked ? " with-tag" : ""}`, "aria-label": `花壇（植えた花 ${flowers.length}本）` }, el("div", { class: "garden-frame" }, bed)),
    picked ? tagPanel(picked) : null,
  );
}

/** 場所を選んでいるあいだ、上に出す帯（植える花の小さな絵・説明・やめる） */
function pickBar(planting, moving) {
  const flowerKey = planting ? planting.flower : moving.flower;
  return el("div", { class: "pick-bar wc-box-s-light", role: "status" },
    el("img", { src: gardenImage(flowerKey, "flower"), alt: "", width: 44, height: 44 }),
    el("p", {}, "花を指で動かして、", el("br"), planting ? "もう一度押すと植わります" : "もう一度押すと植えかえます"),
    el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => { mode = null; if (planting) location.hash = "#/home"; else rerender(); } }, "やめる"),
  );
}

/**
 * 植える（植えかえる）花を、うすく出す。指で引きずって動かし、動かさずに押すとそこに植わる。
 * 花壇のほかの場所を押すと、うすい花がそこへ移る（植えるのは、うすい花を押したときだけ）
 */
function ghostFlower(bed, flowerKey, size, height, place) {
  const hit = Math.max(MIN_HIT, size * 0.6); // 押せる範囲：花の真ん中あたり。小さい花でも 44pt 以上
  const ghost = el("button", { type: "button", class: "g-ghost", "aria-label": mode.kind === "plant" ? "ここに植える" : "ここに植えかえる" },
    el("span", { class: "g-glow", "aria-hidden": "true" }),
    el("img", { src: gardenImage(flowerKey, "leaf"), alt: "", width: 400, height: 400 }),
    el("img", { src: gardenImage(flowerKey, "flower"), alt: "", width: 400, height: 400 }));
  const hitArea = el("span", { class: "g-ghost-hit", "aria-hidden": "true" });
  hitArea.style.width = `${(hit / size) * 100}%`;
  ghost.appendChild(hitArea);
  const moveTo = (spot) => {
    mode.spot = spot;
    place(ghost, { x: spot.x - size / 2, y: spot.y - size / 2, size });
  };
  moveTo(mode.spot);
  // 画面の点 → 花壇の中の場所（pt）
  const toSpot = (clientX, clientY) => {
    const rect = bed.getBoundingClientRect();
    return clampSpot((clientX - rect.left) / rect.width * GARDEN_WIDTH, (clientY - rect.top) / rect.height * height, size, height);
  };

  // 指で引きずる。少しでも動かしたら「動かした」扱いにして、指をはなしても植えない
  let drag = null;
  hitArea.addEventListener("pointerdown", (e) => {
    hitArea.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: mode.spot, moved: false };
    ghost.classList.add("dragging");
  });
  hitArea.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; // 押したときの指のぶれは動かしたことにしない
    drag.moved = true;
    const rect = bed.getBoundingClientRect();
    const k = GARDEN_WIDTH / rect.width;
    moveTo(clampSpot(drag.from.x + (e.clientX - drag.x) * k, drag.from.y + (e.clientY - drag.y) * k, size, height));
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    ghost.classList.remove("dragging");
    ghost.dataset.moved = drag.moved ? "1" : "";
    drag = null;
  };
  hitArea.addEventListener("pointerup", endDrag);
  hitArea.addEventListener("pointercancel", endDrag);

  ghost.addEventListener("click", (e) => {
    e.stopPropagation(); // 花壇の「そこへ移す」は動かさない
    if (ghost.dataset.moved === "1") { ghost.dataset.moved = ""; return; } // 引きずったあとは植えない
    plantHere();
  });
  // 花壇のほかの場所を押したら、うすい花をそこへ移す
  bed.addEventListener("click", (e) => moveTo(toSpot(e.clientX, e.clientY)));
  return ghost;
}

/** うすい花の場所に植える（植えかえる） */
async function plantHere() {
  const doing = mode;
  if (!doing) return;
  mode = null; // 二度押しで2本植わらないように、すぐ見るだけに戻す
  const { x, y } = doing.spot;
  try {
    if (doing.kind === "plant") {
      await plantFlower(doing.goalId, { end: doing.end, x, y });
      toast("花壇に植えました");
    } else {
      await movePlant(doing.goalId, doing.n, x, y);
    }
  } catch (err) {
    console.error(err);
    toast("植えられませんでした。もう一度ためしてください");
    rerender();
  }
}

/**
 * 花を押したときの札。画面の下（下のバーのすぐ上）に張りつける（2026-12-21 しお）。
 * 花のそばの吹き出しにしないのは、重なったとなりの花をかくし、iPhone の狭い幅では、はしの花の吹き出しが画面からはみ出すため。
 * 中身：花の絵・目標のアイコンと名前・植えた日・「植えかえる」「とじる」。花の名前は出さない
 */
function tagPanel(f) {
  return el("section", { class: "garden-tag wc-box", "aria-label": `${f.goal.name}の花` },
    el("img", { class: "tag-art", src: gardenImage(f.flower, "flower"), alt: "", width: 64, height: 64 }),
    el("div", { class: "tag-body" },
      el("p", { class: "tag-goal" }, goalIcon(f.goal.icon), el("span", {}, f.goal.name)),
      el("p", { class: "tag-date" }, `${formatJa(f.plantedOn)}に植えた`),
      el("div", { class: "tag-buttons" },
        el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => { selected = null; rerender(); } }, "とじる"),
        el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: () => { selected = null; mode = { kind: "move", goalId: f.goal.id, n: f.n, spot: null }; rerender(); } }, "植えかえる"),
      ),
    ),
  );
}

function toast(text) {
  const bar = el("p", { class: "toast", role: "alert" }, text);
  document.body.appendChild(bar);
  setTimeout(() => bar.remove(), 4000);
}
