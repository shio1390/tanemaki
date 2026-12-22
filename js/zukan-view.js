// 図鑑の画面（一覧と、花ごとのページ）。2026-12-11 しお決定（くわしくは docs/design.md「図鑑」）。
// 中身は js/zukan.js で✓の記録から毎回計算する（図鑑のためのデータは保存しない）。
// 花の名前を出すのは、この画面だけ。
import { el, icon } from "./dom.js";
import { formatShort } from "./date.js";
import { STAGES, stageImage, flowerByKey } from "./flowers.js";
import { goalIcon, UI_ICONS } from "./icons.js";
import { listGoals, listRecords } from "./store.js";
import { buildZukan } from "./zukan.js";
import { phrased } from "./phrase.js";

const STAGE_LABELS = ["種", "芽", "葉", "つぼみ", "ふくらみ", "花"]; // 6つ並べると狭いので「ふくらんだつぼみ」は短く

/**
 * 図鑑の一覧に出る絵（咲いた花の絵。起動したときとデータが変わったときに先読みする。js/preload.js）
 * 花の種類ごとに1枚なので、咲いた花が3種類なら3枚。花のページの大きな絵も同じ絵
 */
export function zukanImages() {
  return buildZukan(listGoals(), listRecords()).map((entry) => stageImage(entry.flower, 5, false));
}

/** 図鑑の一覧：咲いた花を枠なしで3列に並べる。押すとその花のページへ */
export function renderZukan() {
  const zukan = buildZukan(listGoals(), listRecords());
  const head = el("header", { class: "page-head" }, el("h1", {}, "図鑑"));
  if (zukan.length === 0) {
    return el("div", {}, head,
      el("div", { class: "zukan-empty" },
        el("p", { class: "marks", "aria-hidden": "true" }, el("span", {}, "？"), el("span", {}, "？"), el("span", {}, "？")),
        el("p", {}, "✓が30日分たまって花が咲くと、", el("br"), "ここにその花が並びます。"),
      ),
    );
  }
  return el("div", {}, head,
    el("ul", { class: "zukan-list" }, zukan.map((entry) => {
      const flower = flowerByKey(entry.flower);
      const name = flower?.name ?? entry.flower;
      return el("li", {},
        el("a", { href: `#/flower/${encodeURIComponent(entry.flower)}` },
          el("img", { src: stageImage(entry.flower, 5, false), alt: "", width: 110, height: 110 }),
          el("span", {}, name),
        ),
      );
    })),
  );
}

/** 6段階の小さな絵。種と芽は小さく描いてあるので大きくして出す（flowers.js の zukanZoom）。
 *  style 属性ではなく element.style で入れる（style 属性は CSP〈_headers〉で止まるため） */
function stageImg(key, i, zoom) {
  const img = el("img", { src: stageImage(key, i, false), alt: "", width: 52, height: 52 });
  if (i < 2) img.style.transform = `scale(${zoom[i]})`;
  return img;
}

/** 花のページ：大きな花の絵と名前、その下に目標ごとの6段階と日付 */
export function renderFlowerPage(key) {
  const back = el("a", { class: "icon-btn", href: "#/zukan", "aria-label": "図鑑にもどる" }, icon(UI_ICONS.back));
  const entry = buildZukan(listGoals(), listRecords()).find((e) => e.flower === key);
  const flower = flowerByKey(key);
  if (!entry || !flower) {
    return el("div", {},
      el("header", { class: "sub-head" }, back, el("h1", {}, "図鑑"), el("span")),
      el("p", { class: "coming wc-box" }, "この花は、まだ図鑑にありません。"),
    );
  }
  const zoom = flower.zukanZoom ?? [1, 1];
  return el("div", {},
    el("header", { class: "sub-head" }, back, el("h1", { class: "visually-hidden" }, flower.name), el("span")),
    el("div", { class: "zukan-hero" },
      el("img", { src: stageImage(key, 5, false), alt: "", width: 200, height: 200 }),
      el("p", { class: "flower-name", "aria-hidden": "true" }, flower.name),
      flower.hanakotoba?.length
        ? el("p", { class: "hanakotoba" },
            el("span", { class: "visually-hidden" }, "花言葉 "),
            flower.hanakotoba.map((word) => el("span", { class: "word" }, `「${word}」`)))
        : null,
    ),
    // 目標タイプごとのまとまりに分ける（2026-12-11 しお決定）。片方が0なら、そのまとまりは出さない
    ...[["daily", "毎日つづける"], ["steps", "挑戦する"]].map(([type, title]) => {
      const list = entry.goals.filter(({ goal }) => (goal.type ?? "daily") === type);
      if (list.length === 0) return null;
      return el("section", { class: "zukan-type", "aria-label": title },
        el("h2", { class: "zukan-type-title" }, title),
        el("div", { class: "zukan-goals" }, list.map(({ goal, bloom }) => goalBlock(key, zoom, goal, bloom))),
      );
    }),
  );
}

/** 1つの目標のまとまり：アイコンと名前、6段階の絵と日付。
 *  挑戦する目標は、段階名の代わりにステップの名前（できた順）。咲くのは1回だけなので「〇回咲いた」は出さない */
function goalBlock(key, zoom, goal, bloom) {
  const isSteps = goal.type === "steps";
  return el("section", { class: "zukan-goal wc-box", "aria-label": goal.name },
    el("p", { class: "goal-head" },
      goalIcon(goal.icon),
      el("span", { class: "goal-name" }, goal.name),
      isSteps ? null : el("span", { class: "times" }, `${bloom.blooms.length}回咲いた`),
    ),
    el("ol", { class: "stages" }, bloom.stageDates.map((date, i) => el("li", {},
      el("span", { class: "pic" }, stageImg(key, i, zoom)),
      el("span", { class: `stage-name${isSteps && i > 0 ? " step phrased" : ""}` }, isSteps && i > 0 ? phrased(bloom.stepNames[i - 1]) : STAGE_LABELS[i]),
      el("span", { class: "date" }, el("span", { class: "visually-hidden" }, `${STAGES[i].name}になった日 `), formatShort(date)),
    ))),
  );
}
