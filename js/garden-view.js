// 花壇の画面（2026-12-21 しお決定。くわしくは docs/requirements.md「花壇」）。
// 植えた花を、自分で選んだ場所に並べる（花壇ができる前の花は、植えた順に自動で並べる）。花の名前は出さない（花の名前は図鑑の中だけ）。
// ・植えるとき：ホームの「花壇に植える」→ この画面が開く →「植えたい場所を押してください」→ 押した場所に植わる
// ・植えかえ：花を押す → 札の「植えかえる」→ 新しい場所を押す
// 押した場所に1回で植える形にした（指で引きずる形は、iPhone で画面のスクロールとぶつかりやすいため）
import { el } from "./dom.js";
import { formatJa } from "./date.js";
import { goalIcon } from "./icons.js";
import { findFlower, gardenImage } from "./flowers.js";
import { listGoals, findGoal, plantFlower, movePlant } from "./store.js";
import { gardenFlowers, placeGarden, clampSpot, repeatScale, GARDEN_WIDTH } from "./garden.js";

// 今の操作。null＝見るだけ／{ kind: "plant", goalId, end }＝植える場所を選んでいる／{ kind: "move", goalId, n }＝植えかえる場所を選んでいる
let mode = null;
// 押して札を出している花の key（なければ null）
let selected = null;

const rerender = () => document.dispatchEvent(new Event("tanemaki:rerender"));

/** ホームから：花壇を開いて、植える場所を選んでもらう。end＝植えたらおわりにするか */
export function startPlanting(goalId, end) {
  mode = { kind: "plant", goalId, end };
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
    const hit = Math.max(44, p.size * 0.5);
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
    // 押した場所（画面の点）を、花壇の中の場所（pt）に直して植える
    const size = planting ? sizeOf(planting.flower, planting.planted.length) : sizeOf(moving.flower, moving.n);
    bed.addEventListener("click", async (e) => {
      const rect = bed.getBoundingClientRect();
      const spot = clampSpot((e.clientX - rect.left) / rect.width * GARDEN_WIDTH, (e.clientY - rect.top) / rect.height * height, size, height);
      const doing = mode;
      if (!doing) return;
      mode = null; // 二度押しで2本植わらないように、すぐ見るだけに戻す
      try {
        if (doing.kind === "plant") {
          await plantFlower(doing.goalId, { end: doing.end, ...spot });
          toast("花壇に植えました");
        } else {
          await movePlant(doing.goalId, doing.n, spot.x, spot.y);
        }
      } catch (err) {
        console.error(err);
        toast("植えられませんでした。もう一度ためしてください");
        rerender();
      }
    });
  }

  return el("div", {},
    el("header", { class: "page-head" }, el("h1", {}, "花壇")),
    mode ? pickBar(planting, moving) : null,
    !mode && flowers.length === 0
      ? el("p", { class: "garden-note" }, "咲いた花を植えると、ここに並びます。", el("br"), "ホームで花が咲いたら、右上の印から植えられます。")
      : null,
    el("section", { class: `garden-wrap${picked ? " with-tag" : ""}`, "aria-label": `花壇（植えた花 ${flowers.length}本）` }, el("div", { class: "garden-frame wc-box" }, bed)),
    picked ? tagPanel(picked) : null,
  );
}

/** 場所を選んでいるあいだ、上に出す帯（植える花の小さな絵・説明・やめる） */
function pickBar(planting, moving) {
  const flowerKey = planting ? planting.flower : moving.flower;
  return el("div", { class: "pick-bar wc-box-s-light", role: "status" },
    el("img", { src: gardenImage(flowerKey, "flower"), alt: "", width: 44, height: 44 }),
    el("p", {}, planting ? "植えたい場所を押してください" : "新しい場所を押してください"),
    el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => { mode = null; if (planting) location.hash = "#/home"; else rerender(); } }, "やめる"),
  );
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
        el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: () => { selected = null; mode = { kind: "move", goalId: f.goal.id, n: f.n }; rerender(); } }, "植えかえる"),
      ),
    ),
  );
}

function toast(text) {
  const bar = el("p", { class: "toast", role: "alert" }, text);
  document.body.appendChild(bar);
  setTimeout(() => bar.remove(), 4000);
}
