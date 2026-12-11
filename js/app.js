// アプリの入り口。画面の切り替え（URL の # の後ろで決める）と、各画面の組み立て。
import { el, icon } from "./dom.js";
import { todayKey, addDays, fromKey, formatJa } from "./date.js";
import { ICONS, findIcon } from "./icons.js";
import { FLOWERS, stageImage, STAGES } from "./flowers.js";
import { listGoals, addGoal, subscribe, validateGoalInput, NAME_MAX } from "./store.js";

const screen = document.getElementById("screen");

const ARROW_LEFT = "M15 5L8 12l7 7";
const PLUS = ["M12 5v14", "M5 12h14"];

// ---- 画面の切り替え ----
// #/home・#/new・#/calendar・#/settings。ページは1枚のままで、中身だけ入れ替える
const ROUTES = {
  home: { tab: "home", render: renderHome },
  new: { tab: "home", render: renderNewGoal },
  calendar: { tab: "calendar", render: renderCalendar },
  settings: { tab: "settings", render: renderSettings },
};

function currentRoute() {
  const name = location.hash.replace(/^#\/?/, "");
  return ROUTES[name] ? name : "home";
}

function show() {
  const name = currentRoute();
  const route = ROUTES[name];
  screen.replaceChildren(route.render());
  document.querySelectorAll(".tabbar a").forEach((a) => {
    if (a.dataset.tab === route.tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

window.addEventListener("hashchange", () => {
  show();
  window.scrollTo(0, 0);
});
subscribe(show); // データが変わったら描き直す
show();

// ---- ホーム ----
function renderHome() {
  const today = todayKey();
  const goals = listGoals();

  const tiles = el("section", { class: "tiles", "aria-label": "今日の目標" },
    goals.map((g) => goalTile(g)),
    el("a", { class: "tile add wc-tile-light", href: "#/new" }, icon(PLUS), "目標の種をまく"),
  );

  const rows = el("section", { class: "rows", "aria-label": "目標ごとのこの7日" }, goals.map((g) => weekRow(g, today)));

  return el("div", {},
    el("header", { class: "page-head" },
      el("p", { class: "date" }, formatJa(today)),
      el("h1", {}, "今日の目標"),
    ),
    tiles,
    goals.length === 0
      ? el("p", { class: "empty-note" }, "「目標の種をまく」から始めます。")
      : rows,
  );
}

function goalTile(goal) {
  // D1 では記録がまだないので、いつも「種」の段階の ✓前シルエットを出す。
  // ✓ と段階の計算は D3・D5 で足す。
  const stage = 0;
  return el("div", { class: "tile wc-tile" },
    el("img", { class: "art", src: stageImage(goal.flower, stage, true), alt: STAGES[stage].name, width: 112, height: 112 }),
    el("p", { class: "name" }, icon(findIcon(goal.icon).d), el("span", {}, goal.name)),
  );
}

function weekRow(goal, today) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(today, -i);
    days.push(el("div", { class: "day" },
      el("div", { class: "mark" }, el("span", { class: "dot-off" })),
      el("span", { class: `day-num${i === 0 ? " today" : ""}` }, String(fromKey(key).getDate())),
    ));
  }
  return el("div", { class: "row wc-row" },
    el("span", { class: "row-icon" }, icon(findIcon(goal.icon).d, goal.name)),
    el("div", { class: "days" }, days),
    el("p", { class: "total" }, el("strong", {}, "0"), "日"),
  );
}

// ---- 目標の種をまく ----
function renderNewGoal() {
  let pickedIcon = ICONS[0].key;
  let pickedFlower = FLOWERS.find((f) => f.ready).key;

  const nameInput = el("input", {
    id: "goal-name", class: "text-input wc-box-s-light", type: "text",
    placeholder: "例：爪をかまない", maxlength: NAME_MAX, autocomplete: "off", enterkeyhint: "done",
  });
  const error = el("p", { class: "error", role: "alert" });

  const iconButtons = ICONS.map((ic) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": ic.name,
    "aria-pressed": String(ic.key === pickedIcon),
    onclick: () => { pickedIcon = ic.key; mark(iconButtons, ic.key); },
    "data-key": ic.key,
  }, icon(ic.d)));

  const seedButtons = FLOWERS.map((f) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": f.ready ? f.label : `${f.label}（準備中）`,
    "aria-pressed": String(f.key === pickedFlower), disabled: !f.ready,
    onclick: () => { pickedFlower = f.key; mark(seedButtons, f.key); },
    "data-key": f.key,
  }, f.seedPick
    ? el("img", { class: "seed-img", src: f.seedPick, alt: "", width: 96, height: 96 })
    : el("span", { class: "seed-placeholder" }, "準備中")));

  function submit(event) {
    event.preventDefault();
    const input = { name: nameInput.value, icon: pickedIcon, flower: pickedFlower };
    const problem = validateGoalInput(input);
    if (problem) {
      error.textContent = problem;
      nameInput.focus();
      return;
    }
    addGoal(input);
    location.hash = "#/home";
  }

  return el("form", { onsubmit: submit, novalidate: true },
    el("header", { class: "sub-head" },
      el("a", { class: "icon-btn", href: "#/home", "aria-label": "ホームにもどる" }, icon(ARROW_LEFT)),
      el("h1", {}, "目標の種をまく"),
      el("span"),
    ),
    el("div", { class: "form" },
      el("div", { class: "field" }, el("label", { for: "goal-name" }, "目標の名前"), nameInput, error),
      el("div", { class: "field" }, el("p", { class: "label" }, "アイコン"), el("div", { class: "choices icons" }, iconButtons)),
      el("div", { class: "field" }, el("p", { class: "label" }, "まく種"), el("div", { class: "choices seeds" }, seedButtons)),
      el("div", { class: "field" },
        el("p", { class: "label" }, "目標タイプ"),
        el("p", { class: "type-box wc-box-s-light" }, "毎日つづける"),
        el("p", { class: "hint" }, "期限のある目標（達成型）は、あとの版で加えます"),
      ),
    ),
    el("div", { class: "submit-area" }, el("button", { type: "submit", class: "pill-btn wc-pill" }, "種をまく")),
  );
}

/** 選んだボタンだけ aria-pressed="true" にする（見た目も CSS で濃い枠に変わる） */
function mark(buttons, key) {
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.key === key)));
}

// ---- カレンダー（D9 で作る） ----
function renderCalendar() {
  return el("div", {},
    el("header", { class: "page-head" }, el("h1", {}, "カレンダー")),
    el("p", { class: "coming wc-box" }, "月のカレンダーは、このあとの段階（D9）で作ります。"),
  );
}

// ---- 設定 ----
function renderSettings() {
  const goals = listGoals();
  return el("div", {},
    el("header", { class: "page-head" }, el("h1", {}, "設定")),
    el("div", { class: "settings" },
      el("section", { "aria-labelledby": "s-goals" },
        el("h2", { id: "s-goals" }, "目標"),
        el("div", { class: "goal-list wc-box" },
          goals.length === 0
            ? el("div", { class: "item" }, el("span", {}, "まだ目標がありません"))
            : goals.map((g) => el("div", { class: "item" }, icon(findIcon(g.icon).d), el("span", {}, g.name))),
        ),
      ),
      el("section", { "aria-labelledby": "s-data" },
        el("h2", { id: "s-data" }, "データ"),
        el("div", { class: "box-body wc-box" },
          el("p", {}, "書き出し・読み込みは、このあとの段階（D7）で作ります。"),
        ),
      ),
      el("section", { "aria-labelledby": "s-app" },
        el("h2", { id: "s-app" }, "このアプリについて"),
        el("div", { class: "box-body wc-box" },
          el("p", { class: "strong" }, "たねまき手帳 v0.1"),
          el("p", {}, "ホーム画面に追加して使ってください。Safari で開くだけだと、しばらく使わないうちに記録が消えることがあります。"),
          el("p", {}, "記録はこの端末の中だけに保存し、外には送りません。"),
        ),
      ),
    ),
  );
}

// ---- オフライン用の仕組み（Service Worker）を登録する ----
// http://localhost か https のときだけ動く。ファイルをダブルクリックで開いたとき（file://）は動かない
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service Worker を登録できませんでした", err));
  });
}
