// アプリの入り口。画面の切り替え（URL の # の後ろで決める）と、各画面の組み立て。
import { el, icon } from "./dom.js";
import { todayKey, addDays, fromKey, formatJa } from "./date.js";
import { ICONS, findIcon } from "./icons.js";
import { FLOWERS, stageImage, STAGES, findFlower } from "./flowers.js";
import { init, listGoals, addGoal, subscribe, validateGoalInput, NAME_MAX, isDone, totalDays, toggleDone, snapshot, replaceData, findGoal, updateGoal, deleteGoal, recordRange, listRecords } from "./store.js";
import { renderCalendar } from "./calendar.js";
import { buildExport, exportFileName, parseImport, MAX_FILE_BYTES } from "./backup.js";
import { growth, bloomsAt } from "./growth.js";
import { backupReminder, SNOOZE_DAYS } from "./reminder.js";
import { stamp } from "./stamp.js";
import { renderZukan, renderFlowerPage } from "./zukan-view.js";
import { goalBloom } from "./zukan.js";

const screen = document.getElementById("screen");

const ARROW_LEFT = "M15 5L8 12l7 7";
const PLUS = ["M12 5v14", "M5 12h14"];
const CHECK = "M5 12.5l5 5 9-10";
const CHEVRON = "M9 5l7 7-7 7";

// ---- 画面の切り替え ----
// #/home・#/new・#/calendar・#/zukan・#/flower/<花>・#/settings・#/goal/<目標の番号>。ページは1枚のままで、中身だけ入れ替える
const ROUTES = {
  home: { tab: "home", render: renderHome },
  new: { tab: "home", render: renderNewGoal },
  calendar: { tab: "calendar", render: () => renderCalendar(saveFailed) },
  zukan: { tab: "zukan", render: renderZukan },
  flower: { tab: "zukan", render: (key) => renderFlowerPage(key) },
  settings: { tab: "settings", render: renderSettings },
  goal: { tab: "settings", render: (id) => renderGoalSettings(id) },
};

/** # の後ろを「画面の名前」と「番号など（あれば）」に分ける。例 #/goal/abc → { name: "goal", param: "abc" } */
function currentRoute() {
  const [name, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  const param = rest.length ? decodeURIComponent(rest.join("/")) : null;
  return ROUTES[name] ? { name, param } : { name: "home", param: null };
}

function show() {
  const { name, param } = currentRoute();
  const route = ROUTES[name];
  screen.replaceChildren(route.render(param));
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
document.addEventListener("tanemaki:rerender", show); // カレンダーで目標や月を切り替えたとき

// 日付が変わったまま開きっぱなしのとき、アプリに戻ってきたら今日の日付で描き直す
let shownDay = todayKey();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && todayKey() !== shownDay) show();
});

// IndexedDB から読み込んでから、最初の画面を描く
init().catch((err) => {
  console.error(err);
  screen.replaceChildren(el("p", { class: "coming wc-box" },
    "記録を読み込めませんでした。プライベートブラウズでは保存できないことがあります。通常の画面で開き直してください。"));
});

/** 保存に失敗したときに知らせる */
function saveFailed(err) {
  console.error(err);
  alertBar("保存できませんでした。もう一度押してください");
}
function alertBar(text) {
  const bar = el("p", { class: "toast", role: "alert" }, text);
  document.body.appendChild(bar);
  setTimeout(() => bar.remove(), 4000);
}

// ---- ホーム ----
function renderHome() {
  const today = todayKey();
  shownDay = today;
  const goals = listGoals();

  const tiles = el("section", { class: "tiles", "aria-label": "今日の目標" },
    goals.map((g) => goalTile(g, today)),
    el("a", { class: "tile add wc-tile-light", href: "#/new" }, icon(PLUS), "目標の種をまく"),
  );

  const rows = el("section", { class: "rows", "aria-label": "目標ごとのこの7日" }, goals.map((g) => weekRow(g, today)));

  return el("div", {},
    el("header", { class: "page-head" },
      el("p", { class: "date" }, formatJa(today)),
      el("h1", {}, "今日の目標"),
    ),
    backupNote(today),
    tiles,
    goals.length === 0
      ? el("p", { class: "empty-note" }, "「目標の種をまく」から始めます。")
      : rows,
  );
}

// 花が咲いた目標の番号。✓を押したときに入れ、描き直したホームで1回だけ演出を出して空にする
let bloomingGoalId = null;

function goalTile(goal, today) {
  // 段階は保存せず、✓の合計日数から毎回計算する
  const done = isDone(goal.id, today);
  const { stage } = growth(totalDays(goal.id));
  // ✓前は今の段階の水彩シルエット、✓後は本来のイラスト（design.md「✓前のシルエット」）
  const art = el("img", {
    class: "art", src: stageImage(goal.flower, stage, !done), width: 112, height: 112,
    alt: `${STAGES[stage].name}${done ? "" : "（今日はまだ）"}`,
  });
  const badge = el("button", {
    type: "button", class: `check ${done ? "wc-dot on" : "wc-ring"}`,
    "aria-pressed": String(done), "aria-label": `${goal.name}：今日の✓`,
    onclick: async (event) => {
      event.currentTarget.disabled = true; // 二度押しを防ぐ
      // この✓で合計が30日・60日…になるなら、花が咲く（✓を外すときは出さない）
      if (!done && bloomsAt(totalDays(goal.id) + 1)) bloomingGoalId = goal.id;
      try { await toggleDone(goal.id, today); } catch (err) { bloomingGoalId = null; saveFailed(err); show(); }
    },
  }, icon(CHECK));
  const blooming = bloomingGoalId === goal.id && done;
  if (blooming) bloomingGoalId = null; // 1回だけ
  return el("div", { class: `tile wc-tile${blooming ? " blooming" : ""}`, "data-flower": goal.flower },
    blooming ? bloomEffect() : null,
    art,
    el("p", { class: "name" }, icon(findIcon(goal.icon).d), el("span", {}, goal.name)),
    badge,
  );
}

/**
 * 花が咲いたときの小さな演出（CSS の .blooming で動く）。
 * 褒める言葉は出さない約束なので、目に見えるのは「絵の後ろが花の色でぼんやり光って消える」動きだけ
 * （花びらが舞う案は、水彩の絵と比べて違和感があったので外した。2026-12-11 しお）。
 * 画面の読み上げを使う人には「花が咲きました」とだけ伝える（見た目には出ない）
 */
function bloomEffect() {
  return el("div", { class: "bloom" },
    el("span", { class: "bloom-wash", "aria-hidden": "true" }),
    el("span", { class: "visually-hidden", role: "status" }, "花が咲きました"),
  );
}

function weekRow(goal, today) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(today, -i);
    // その日に✓していれば、その日の段階のスタンプ（js/stamp.js）
    let mark = el("span", { class: "dot-off" });
    if (isDone(goal.id, key)) {
      const stage = growth(totalDays(goal.id, key)).stage;
      mark = el("span", { role: "img", "aria-label": STAGES[stage].name }, stamp(goal.flower, stage));
    }
    days.push(el("div", { class: "day" },
      el("div", { class: "mark" }, mark),
      el("span", { class: `day-num${i === 0 ? " today" : ""}` }, String(fromKey(key).getDate())),
    ));
  }
  return el("div", { class: "row wc-row" },
    el("span", { class: "row-icon" }, icon(findIcon(goal.icon).d, goal.name)),
    el("div", { class: "days" }, days),
    el("p", { class: "total" }, el("strong", {}, String(totalDays(goal.id))), "日"),
  );
}

// ---- ホーム：書き出しのお知らせ ----
const SNOOZE_KEY = "tanemaki.backupSnooze"; // 「あとで」を押したとき、いつまで出さないか（この端末だけのメモ）

function backupNote(today) {
  const { first, latest } = recordRange();
  const { show: needed, days } = backupReminder({
    today,
    lastExport: localStorage.getItem(LAST_EXPORT_KEY),
    snoozedUntil: localStorage.getItem(SNOOZE_KEY),
    firstRecord: first,
    latestRecord: latest,
  });
  if (!needed) return null;
  const text = days === null
    ? "まだ一度も書き出していません。"
    : `最後に書き出してから${days}日たちました。`;
  return el("section", { class: "backup-note wc-box-s-light", "aria-label": "書き出しのお知らせ" },
    el("p", {}, text, el("br"), "記録はこの端末の中だけにあります。"),
    el("div", { class: "backup-buttons" },
      el("button", {
        type: "button", class: "data-btn plain wc-box-s",
        onclick: () => { localStorage.setItem(SNOOZE_KEY, addDays(today, SNOOZE_DAYS)); show(); },
      }, "あとで"),
      el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: () => exportData() }, "書き出す"),
    ),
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

  // 絵がそろった花（ready: true）だけを出す。描いている途中の花は、種選びに出さない（2026-12-11 しお決定）
  const seedButtons = FLOWERS.filter((f) => f.ready).map((f) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": f.ready ? f.label : `${f.label}（準備中）`,
    "aria-pressed": String(f.key === pickedFlower), disabled: !f.ready,
    onclick: () => { pickedFlower = f.key; mark(seedButtons, f.key); },
    "data-key": f.key,
  }, f.seedPick
    ? el("img", { class: "seed-img", src: f.seedPick, alt: "", width: 96, height: 96 })
    : el("span", { class: "seed-placeholder" }, "準備中")));

  async function submit(event) {
    event.preventDefault();
    const input = { name: nameInput.value, icon: pickedIcon, flower: pickedFlower };
    const problem = validateGoalInput(input);
    if (problem) {
      error.textContent = problem;
      nameInput.focus();
      return;
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true; // 二度押しで同じ目標が2つできるのを防ぐ
    try {
      await addGoal(input);
      location.hash = "#/home";
    } catch (err) {
      console.error(err);
      error.textContent = "保存できませんでした。もう一度押してください";
      button.disabled = false;
    }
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
            : goals.map((g) => el("a", { class: "item link", href: `#/goal/${encodeURIComponent(g.id)}` },
              icon(findIcon(g.icon).d), el("span", {}, g.name), icon(CHEVRON))),
        ),
        goals.length > 0 ? el("p", { class: "hint list-hint" }, "押すと、名前やアイコンを変えたり、目標を消したりできます。") : null,
      ),
      dataSection(),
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

// ---- 目標ごとの設定（名前・アイコンを変える、目標を消す） ----
function renderGoalSettings(id) {
  const goal = id ? findGoal(id) : null;
  const back = el("a", { class: "icon-btn", href: "#/settings", "aria-label": "設定にもどる" }, icon(ARROW_LEFT));
  if (!goal) {
    return el("div", {},
      el("header", { class: "sub-head" }, back, el("h1", {}, "目標の設定"), el("span")),
      el("p", { class: "coming wc-box" }, "この目標は見つかりませんでした。"),
    );
  }

  let pickedIcon = goal.icon;
  const nameInput = el("input", {
    id: "goal-name", class: "text-input wc-box-s-light", type: "text",
    maxlength: NAME_MAX, autocomplete: "off", enterkeyhint: "done",
  });
  nameInput.value = goal.name; // 値は属性ではなく value に入れる（文字としてそのまま入る）
  const error = el("p", { class: "error", role: "alert" });

  const iconButtons = ICONS.map((ic) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": ic.name,
    "aria-pressed": String(ic.key === pickedIcon),
    onclick: () => { pickedIcon = ic.key; mark(iconButtons, ic.key); },
    "data-key": ic.key,
  }, icon(ic.d)));

  const flower = findFlower(goal.flower);
  const total = totalDays(goal.id);

  async function submit(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await updateGoal(goal.id, { name: nameInput.value, icon: pickedIcon });
      location.hash = "#/settings";
      alertBar("変更を保存しました");
    } catch (err) {
      console.error(err);
      error.textContent = err.message || "保存できませんでした。もう一度押してください";
      button.disabled = false;
      nameInput.focus();
    }
  }

  async function remove() {
    // 図鑑は記録から毎回計算するので、目標を消すと図鑑からも消える。咲いていた目標なら、そのことも伝える
    const bloomed = goalBloom(goal, listRecords()) !== null;
    const ok = await confirmDialog(
      "この目標を消しますか？",
      `「${goal.name}」と、✓した記録${total}日分が消えます。${bloomed ? "図鑑からも消えます。" : ""}元に戻せません。\n残しておきたいときは、先に設定の「書き出す」で保存してください。`,
      "消す",
    );
    if (!ok) return;
    try {
      await deleteGoal(goal.id);
      location.hash = "#/settings";
      alertBar("目標を消しました");
    } catch (err) {
      saveFailed(err);
    }
  }

  return el("form", { onsubmit: submit, novalidate: true },
    el("header", { class: "sub-head" }, back, el("h1", {}, "目標の設定"), el("span")),
    el("div", { class: "form" },
      el("div", { class: "field" }, el("label", { for: "goal-name" }, "目標の名前"), nameInput, error),
      el("div", { class: "field" }, el("p", { class: "label" }, "アイコン"), el("div", { class: "choices icons" }, iconButtons)),
      el("div", { class: "field" },
        el("p", { class: "label" }, "まいた種"),
        el("div", { class: "goal-facts wc-box-s-light" },
          el("img", { class: "seed-img small", src: flower.seedPick, alt: flower.label, width: 64, height: 64 }),
          el("div", {},
            el("p", {}, `${formatJa(goal.createdAt)}にまいた`),
            el("p", {}, `✓した日：合計${total}日`),
          ),
        ),
        el("p", { class: "hint" }, "種は、あとから変えられません（育ってきた絵の流れが変わってしまうため）。"),
      ),
    ),
    el("div", { class: "submit-area" }, el("button", { type: "submit", class: "pill-btn wc-pill" }, "変更を保存")),
    el("div", { class: "danger-area" },
      el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: remove }, "この目標を消す"),
    ),
  );
}

// ---- 設定：書き出し・読み込み ----
const LAST_EXPORT_KEY = "tanemaki.lastExport"; // 最後に書き出した日（この端末だけの小さなメモなので localStorage に置く）

function dataSection() {
  const status = el("p", { class: "status", role: "status" });
  const fileInput = el("input", { type: "file", accept: "application/json,.json", hidden: true });
  const last = localStorage.getItem(LAST_EXPORT_KEY);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ""; // 同じファイルをもう一度選べるように
    if (!file) return;
    status.textContent = "";
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("ファイルが大きすぎます");
      const data = parseImport(await file.text()); // 中身を確かめる（形が違えばここで止まる）
      const now = snapshot();
      const ok = await confirmDialog(
        "読み込んで上書きしますか？",
        `ファイルの中身：目標${data.goals.length}個・記録${data.records.length}日分\n今のデータ（目標${now.goals.length}個・記録${now.records.length}日分）は置きかわり、元に戻せません。`,
        "上書きする",
      );
      if (!ok) { status.textContent = "読み込みをやめました"; return; }
      await replaceData(data);
      alertBar("読み込みました");
    } catch (err) {
      console.error(err);
      status.textContent = `読み込めませんでした：${err.message}`;
    }
  });

  return el("section", { "aria-labelledby": "s-data" },
    el("h2", { id: "s-data" }, "データ"),
    el("div", { class: "box-body wc-box" },
      el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: () => exportData(status) }, "書き出す（JSON）"),
      el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => fileInput.click() }, "読み込む"),
      fileInput,
      status,
      el("p", {}, `最後に書き出した日：${last ? formatJa(last) : "まだありません"}`),
      el("p", {}, "記録は iPhone だけで行います。PC・iPad には書き出したファイルを置いてバックアップにします。読み込むと、今のデータは置きかわります。書き出したファイルには、目標の名前と記録がそのまま（暗号化せずに）入っています。クラウドやメールに置くときは共有を「自分のみ」にし、人に送らないでください。"),
    ),
  );
}

/** 書き出す。status（設定画面の文字の場所）がなければ、失敗は画面下の帯で知らせる */
async function exportData(status = null) {
  const { goals, records } = snapshot();
  const json = JSON.stringify(buildExport(goals, records), null, 2);
  const name = exportFileName();
  const file = new File([json], name, { type: "application/json" });
  try {
    // iPhone・iPad：共有シートを出す（「"ファイル"に保存」などを選べる）
    // PC：ふつうのダウンロード
    const touch = matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const url = URL.createObjectURL(file);
      const a = el("a", { href: url, download: name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    localStorage.setItem(LAST_EXPORT_KEY, todayKey());
    show();
    alertBar("書き出しました");
  } catch (err) {
    if (err?.name === "AbortError") return; // 共有シートを閉じただけ
    console.error(err);
    if (status) status.textContent = "書き出せませんでした";
    else alertBar("書き出せませんでした");
  }
}

/** 確認の小さな画面（<dialog>）。「はい」なら true */
function confirmDialog(title, body, okLabel) {
  return new Promise((resolve) => {
    const dialog = el("dialog", { class: "confirm wc-box" },
      el("h2", {}, title),
      ...body.split("\n").map((line) => el("p", {}, line)),
      el("div", { class: "confirm-buttons" },
        el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => dialog.close("no") }, "やめる"),
        el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: () => dialog.close("yes") }, okLabel),
      ),
    );
    dialog.addEventListener("close", () => { resolve(dialog.returnValue === "yes"); dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

// ---- オフライン用の仕組み（Service Worker）を登録する ----
// http://localhost か https のときだけ動く。ファイルをダブルクリックで開いたとき（file://）は動かない
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service Worker を登録できませんでした", err));
  });
}
