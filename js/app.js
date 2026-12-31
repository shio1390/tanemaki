// アプリの入り口。画面の切り替え（URL の # の後ろで決める）と、各画面の組み立て。
import { el, icon } from "./dom.js";
import { todayKey, addDays, fromKey, formatJa, formatShort } from "./date.js";
import { ICONS, goalIcon, UI_ICONS } from "./icons.js";
import { FLOWERS, stageImage, STAGES, findFlower } from "./flowers.js";
import { init, listGoals, activeGoals, bringBackGoal, addGoal, subscribe, validateGoalInput, NAME_MAX, isDone, totalDays, toggleDone, snapshot, replaceData, findGoal, updateGoal, deleteGoal, recordRange, listRecords, setStepDone } from "./store.js";
import { STEP_COUNT, STEP_NAME_MAX, stepsDone, nextStep } from "./steps.js";
import { renderCalendar, openGoalInCalendar, calendarImages } from "./calendar.js";
import { warm, imagesReady } from "./preload.js";
import { buildExport, exportFileName, parseImport, summarize, MAX_FILE_BYTES } from "./backup.js";
import { growth, growsOnNextCheck } from "./growth.js";
import { prepareGrowth, prepareCheckGrowth, renderUnlessGrowing, takeArrived } from "./grow-show.js";
import { backupReminder, SNOOZE_DAYS } from "./reminder.js";
import { stamp } from "./stamp.js";
import { renderZukan, renderFlowerPage, zukanImages } from "./zukan-view.js";
import { goalBloom } from "./zukan.js";
import { canPlant } from "./garden.js";
import { hideSplash } from "./splash.js";
import { renderGarden, gardenImages, startPlanting, cancelGardenMode } from "./garden-view.js";

const screen = document.getElementById("screen");

const { back: ARROW_LEFT, forward: CHEVRON, plus: PLUS, check: CHECK, plant: PLANT } = UI_ICONS;

// ---- 画面の切り替え ----
// #/home・#/new・#/calendar・#/garden・#/zukan・#/flower/<花>・#/settings・#/goal/<目標の番号>。ページは1枚のままで、中身だけ入れ替える
const ROUTES = {
  home: { tab: "home", render: renderHome },
  new: { tab: "home", render: renderNewGoal },
  calendar: { tab: "calendar", render: () => renderCalendar(saveFailed) },
  garden: { tab: "garden", render: renderGarden },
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
  latestShow++;
  putOnScreen(buildScreen());
}

// カレンダーで目標や月を切り替えたとき・図鑑を開いたとき：新しい画面の絵がそろってから入れ替える（絵がちらつかないように。js/preload.js）。
// 絵は起動したときに先読みしてあるので、ふだんは待たずにすぐ入れ替わる。読めていないときも最大 0.3 秒で入れ替える
const WAIT_IMAGES_MS = 300;
let latestShow = 0; // 何回目の描き直しか。待っているあいだに次の描き直しが来たら、古いほうは出さない
async function showWhenImagesReady() {
  const mine = ++latestShow;
  const next = buildScreen();
  await imagesReady(next.node, WAIT_IMAGES_MS);
  if (mine === latestShow) putOnScreen(next);
}

/** 今の # に合わせて画面を組み立てる（まだ出さない） */
function buildScreen() {
  const { name, param } = currentRoute();
  const route = ROUTES[name];
  return { node: route.render(param), tab: route.tab };
}

/** 組み立てた画面を出す */
function putOnScreen({ node, tab }) {
  shownDay = todayKey();
  screen.replaceChildren(node);
  fitTileNames();
  document.querySelectorAll(".tabbar a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

/**
 * ホームのパネルの目標名：1行に入りきらないものだけ、字を小さくして2行にする（css の .tile .name.long）。
 * 何文字で入りきらないかは画面の幅と字の形で変わるので、文字数ではなく実際の幅を測って決める
 */
function fitTileNames() {
  for (const name of screen.querySelectorAll(".tile .name")) {
    name.classList.remove("long");
    const span = name.querySelector("span");
    const oneLine = parseFloat(getComputedStyle(span).lineHeight) * 1.5;
    if (span.scrollHeight > oneLine) name.classList.add("long");
  }
}
// 同梱の書体（Zen Maru Gothic）が読み込み終わると字の幅が変わるので、測り直す
document.fonts?.ready.then(fitTileNames);
window.addEventListener("resize", fitTileNames); // 画面を横にしたときなど

// 画面を移ったとき。図鑑・花壇は絵が多いので、カレンダーと同じく絵がそろってから入れ替える（最大 0.3 秒。js/preload.js）
const WAIT_IMAGES_ROUTES = ["zukan", "flower", "garden"];
window.addEventListener("hashchange", async () => {
  if (currentRoute().name !== "garden") cancelGardenMode(); // 花壇で植える場所を選んでいる途中にほかの画面へ移ったら、やめる
  if (WAIT_IMAGES_ROUTES.includes(currentRoute().name)) await showWhenImagesReady();
  else show();
  window.scrollTo(0, 0);
});
subscribe(() => renderUnlessGrowing(show)); // データが変わったら描き直す（育つ演出のあいだは、演出が消えてから）
// 起動したときと、データが変わったとき（✓で段階が変わる・目標が増える）に、カレンダーの絵を先読みする。同じ絵は2回読まない
subscribe(() => warm(calendarImages(activeGoals())));
// 図鑑の一覧に出る花の絵も先読みする（咲いた花の種類の数だけ。花のページの小さな6段階は、開くときに待つ）
subscribe(() => warm(zukanImages()));
subscribe(() => warm(gardenImages())); // 花壇の絵（植えた花の種類ごとに葉と花の2枚）
document.addEventListener("tanemaki:rerender", showWhenImagesReady); // カレンダーで目標や月を切り替えたとき

// 日付が変わったら、ホームとカレンダーを今日の日付で描き直す。
// ・アプリに戻ってきたとき（visibilitychange）と、開きっぱなしで0時をまたいだとき（1分ごとに確かめる）
// ・目標を作る画面や設定は描き直さない（入力の途中の文字が消えてしまうため）
let shownDay = todayKey();
function redrawIfDayChanged() {
  if (document.visibilityState !== "visible" || todayKey() === shownDay) return;
  if (["home", "calendar"].includes(currentRoute().name)) show();
}
document.addEventListener("visibilitychange", redrawIfDayChanged);
setInterval(redrawIfDayChanged, 60 * 1000);

// IndexedDB から読み込んでから、最初の画面を描く
init().catch((err) => {
  console.error(err);
  screen.replaceChildren(el("p", { class: "coming wc-box" },
    "記録を読み込めませんでした。プライベートブラウズでは保存できないことがあります。通常の画面で開き直してください。"));
}).then(() => hideSplash(screen)); // 描けたら（読み込めなかったときも）、起動の画面を消す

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
  const goals = activeGoals(); // 花壇に植えて「おわりにした」目標は出さない

  const tiles = el("section", { class: "tiles", "aria-label": "今日の目標" },
    goals.map((g) => (g.type === "steps" ? stepsTile(g) : goalTile(g, today))),
    el("a", { class: "tile add wc-tile-light", href: "#/new" }, icon(PLUS), "目標の種をまく"),
  );

  const rows = el("section", { class: "rows", "aria-label": "目標ごとのこの7日" }, goals.map((g) => (g.type === "steps" ? stepsRow(g) : weekRow(g, today))));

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

function goalTile(goal, today) {
  // 咲いた花をまだ植えていないときは、花の絵のまま、✓の代わりに「花壇に植える」（植えるまで✓は押せない。2026-12-21 しお）
  if (canPlant(goal, listRecords())) return tileShell(goal, tileArt(goal, 5, false, STAGES[5].name), null, plantBadge(goal));
  // 段階は保存せず、✓の合計日数から毎回計算する
  const done = isDone(goal.id, today);
  const total = totalDays(goal.id);
  const { stage } = growth(total, goal);
  // 今日✓すると次の段階へ育つ日は、✓の輪の色を少し変える（design.md「育つ日の✓」）
  const growsToday = !done && growsOnNextCheck(total, goal);
  // ✓前は今の段階の水彩シルエット、✓後は本来のイラスト（design.md「✓前のシルエット」）
  const art = tileArt(goal, stage, !done, `${STAGES[stage].name}${done ? "" : "（今日はまだ）"}`);
  const badge = el("button", {
    type: "button", class: `check ${done ? "wc-dot on" : `wc-ring${growsToday ? " grows" : ""}`}`,
    "aria-pressed": String(done), "aria-label": `${goal.name}：今日の✓`,
    onclick: async (event) => {
      event.currentTarget.disabled = true; // 二度押しを防ぐ
      // 押した瞬間の日付で記録する。画面を出したまま0時をまたいでも、前の日の✓を変えないため
      // （例：12/31 に✓済みの画面を出したまま 1/1 0:01 に押す → 1/1 に✓がつく。12/31 は変わらない）
      const day = todayKey();
      const doneNow = isDone(goal.id, day);
      // この✓で次の段階へ育つなら、大きな演出を出す（✓を外すときは出さない。js/grow-show.js）
      const growing = prepareCheckGrowth(goal, totalDays(goal.id), doneNow);
      try {
        await toggleDone(goal.id, day);
        growing?.show();
      } catch (err) { growing?.cancel(); saveFailed(err); show(); }
    },
  }, icon(CHECK));
  return tileShell(goal, art, null, badge);
}

/**
 * ホームのパネルの外側（毎日つづける・挑戦するで共通）。
 * 並び：押すとカレンダーへ移るリンク・絵・目標名・extra（ステップの数など）・✓のまわりの帯・✓
 * @param {Element|null} badge ✓のボタン。ない（挑戦する目標で花が咲いた）ときは、まわりの帯も出さない
 */
function tileShell(goal, art, extra, badge) {
  return el("div", { class: "tile wc-tile", "data-flower": goal.flower },
    tileLink(goal),
    art,
    el("p", { class: "name" }, goalIcon(goal.icon), el("span", {}, goal.name)),
    extra,
    badge ? checkGuard() : null,
    badge,
  );
}

/** パネルの絵（112pt）。演出のあとに描き直したときだけ、小さく「変わった」動きをつける */
function tileArt(goal, stage, silhouette, alt) {
  return el("img", {
    class: `art${takeArrived(goal.id) ? " arrive" : ""}`, src: stageImage(goal.flower, stage, silhouette), width: 112, height: 112, alt,
  });
}

/**
 * パネルを押すと、その目標のカレンダーを今月で開く（7日の行と同じ動き。2026-12-15 しお）。
 * パネルいっぱいに透明なリンクを敷き、絵や目標名はその上に見えているだけ（絵はタップを受け取らない）。
 * ✓は別のボタンとしてリンクより手前にあるので、✓を押してもカレンダーへは移らない
 */
function tileLink(goal) {
  return el("a", {
    class: "tile-link", href: "#/calendar", "aria-label": `${goal.name}のカレンダーを開く`,
    onclick: () => openGoalInCalendar(goal.id),
  });
}

/**
 * ✓のまわり8ptの「押しても何も起きない帯」（2026-12-15 しお）。
 * ✓を少し外して押したときに、ねらいとちがってカレンダーへ移らないようにする。
 * ✓自体の押せる範囲は広げない（外したタップで記録がつくほうが気づきにくいため）
 */
function checkGuard() {
  return el("span", { class: "check-guard", "aria-hidden": "true" });
}

function weekRow(goal, today) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(today, -i);
    // その日に✓していれば、その日の段階のスタンプ（js/stamp.js）
    let mark = el("span", { class: "dot-off" });
    if (isDone(goal.id, key)) {
      const stage = growth(totalDays(goal.id, key), goal).stage;
      mark = el("span", { role: "img", "aria-label": STAGES[stage].name }, stamp(goal.flower, stage));
    }
    days.push(el("div", { class: "day" },
      el("div", { class: "mark" }, mark),
      el("span", { class: `day-num${i === 0 ? " today" : ""}` }, String(fromKey(key).getDate())),
    ));
  }
  return rowLink(goal,
    el("div", { class: "days" }, days),
    el("p", { class: "total" }, el("strong", {}, String(totalDays(goal.id))), "日"),
  );
}

/**
 * 7日の行の外側：並びは「アイコン・7日・合計」（目標名は出さない。2026-12-12 しお）。
 * 行を押すと、その目標のカレンダーを今月で開く（長い目標名の全文もそこで読める）
 */
function rowLink(goal, middle, total) {
  return el("a", {
    class: "row wc-row", href: "#/calendar", "aria-label": `${goal.name}のカレンダーを開く`,
    onclick: () => openGoalInCalendar(goal.id),
  },
    el("span", { class: "row-icon" }, goalIcon(goal.icon)),
    middle,
    total,
  );
}

// ---- ホーム：挑戦する目標（docs/requirements.md「目標タイプ」） ----
// ふだんは今の段階のイラスト（できたことは消えないので、シルエットに戻さない）。
// ✓は「今日やったか」ではなく、いつでも押せる輪。押すとステップの一覧が出て、できたものを選ぶ。

function stepsTile(goal) {
  const stage = stepsDone(goal.steps);
  const bloomed = stage === STEP_COUNT;
  const art = tileArt(goal, stage, false, STAGES[stage].name);
  const count = `${stage}/${STEP_COUNT}`;
  // 挑戦する目標は✓の代わりに、水彩の輪の中の「2/5」がボタン（押すとステップの一覧。2026-12-17 しお）。
  // 毎日の目標の✓と同じ輪なので「押せる場所」だと分かる。字は 14px のまま、分子を上・分母を下へ 2px ずらして輪に収める。
  // 咲いたら完成なので、「5/5」は輪のない札で、ただの表示（押すとパネルと同じくカレンダーへ）
  // 咲いて、まだ植えていないときは「花壇に植える」（植えるとホームから外れる）
  if (bloomed && canPlant(goal, [])) return tileShell(goal, art, null, plantBadge(goal));
  const badge = bloomed
    ? null
    : el("button", { type: "button", class: "check step-count wc-ring", "aria-label": `${goal.name}：ステップ ${count}。できたステップを選ぶ` },
      el("span", { class: "frac" },
        el("span", { class: "num" }, String(stage)), el("span", { class: "slash" }, "/"), el("span", { class: "den" }, String(STEP_COUNT))));
  if (badge) badge.addEventListener("click", () => openStepSheet(goal));
  return tileShell(goal, art,
    bloomed ? el("span", { class: "step-count done", "aria-label": `ステップ ${count}` }, el("span", { class: "pill" }, count)) : null,
    badge);
}

// ---- ホーム：花壇に植える（docs/requirements.md「花壇」） ----

/** ✓（挑戦するは「2/5」）の場所に出す「花壇に植える」の印。押せる範囲は✓と同じ 44pt */
function plantBadge(goal) {
  return el("button", {
    type: "button", class: "check plant wc-dot on", "aria-label": `${goal.name}：咲いた花を花壇に植える`,
    onclick: () => (goal.type === "steps" ? plantSteps(goal) : openPlantSheet(goal)),
  }, icon(PLANT));
}

/** 挑戦する目標：確かめてから、花壇で場所を選んで植える。咲いたら完成なので、植えるとホームから外れる */
async function plantSteps(goal) {
  const ok = await confirmDialog("花壇に植えますか？",
    `「${goal.name}」の花を、花壇の好きな場所に植えます。植えるとホームからは外れます。\n記録は図鑑に残ります。設定の「おわった目標」からホームに戻すこともできます。`, "場所をえらぶ");
  if (!ok) return;
  startPlanting(goal.id, true);
}

const CHOSEN_MS = 200; // 選んだ枠を濃くして見せる時間

/** 毎日つづける目標：植えたあと、つづける（次の周へ）か、おわりにするかを選ぶ */
function openPlantSheet(goal) {
  const total = totalDays(goal.id);
  // 選んだら花壇が開き、うすく出た花を動かして、もう一度押して植える（js/garden-view.js）
  // 押した選択肢は、種まきの画面と同じく水彩の枠を濃くして見せてから閉じる（すぐ閉じると、選んだことが見えないため）
  let chosen = false;
  const choice = (title, sub, end) => el("button", {
    type: "button", class: "plant-choice wc-box-s-light", "aria-pressed": "false",
    onclick: (event) => {
      if (chosen) return; // 二度押しを防ぐ
      chosen = true;
      event.currentTarget.setAttribute("aria-pressed", "true");
      setTimeout(() => {
        if (!dialog.open) return; // 待っているあいだに「やめる」で閉じた
        dialog.close();
        startPlanting(goal.id, end);
      }, CHOSEN_MS);
    },
  }, el("span", { class: "plant-title" }, title), el("span", { class: "plant-sub" }, sub));
  const dialog = el("dialog", { class: "step-sheet wc-box", "aria-label": `${goal.name}の花を花壇に植える` },
    el("p", { class: "sheet-goal" }, goalIcon(goal.icon), el("span", {}, goal.name)),
    el("h2", {}, "花壇に植えます"),
    choice("植えて、つづける", `ホームに残り、次の周の種から育てます（${total + 1}日目から）`, false),
    choice("植えて、おわりにする", "ホームから外します。記録は図鑑に残り、設定からホームに戻せます", true),
    el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => dialog.close() }, "やめる"),
  );
  dialog.addEventListener("close", () => dialog.remove());
  openDialog(dialog);
}

function stepsRow(goal) {
  const stage = stepsDone(goal.steps);
  const next = nextStep(goal.steps);
  return rowLink(goal,
    el("p", { class: "next-step" }, next ? `次：${next.name}` : ""),
    el("p", { class: "total" }, el("strong", {}, String(stage)), `/${STEP_COUNT}`),
  );
}

/**
 * ステップの一覧（下から出る小さな画面）。まだのものを押すと今日の日付で「できた」に。
 * 済んだものを押すと、確かめてから取り消す（押しまちがいの直し用）
 */
function openStepSheet(goal) {
  const dialog = el("dialog", { class: "step-sheet wc-box", "aria-label": `${goal.name}のステップ` },
    el("p", { class: "sheet-goal" }, goalIcon(goal.icon), el("span", {}, goal.name)),
    el("h2", {}, "どのステップができた？"),
    el("ul", { class: "step-list" }, goal.steps.map((s, i) => el("li", {},
      el("button", {
        type: "button", class: `step-btn${s.doneOn ? " done" : ""}`, "aria-pressed": String(s.doneOn !== null),
        onclick: () => choose(i, s),
      },
      el("span", { class: `ck ${s.doneOn ? "wc-dot on" : "wc-ring"}` }, s.doneOn ? icon(CHECK) : null),
      el("span", { class: "step-name" }, s.name),
      el("span", { class: "step-date" }, s.doneOn ? formatShort(s.doneOn) : "")),
    ))),
    el("button", { type: "button", class: "data-btn plain wc-box-s", onclick: () => dialog.close() }, "やめる"),
  );
  async function choose(index, step) {
    dialog.close();
    if (step.doneOn) {
      const ok = await confirmDialog("取り消しますか？", `「${step.name}」を、まだできていないことにします。絵は1段階もどります。`, "取り消す");
      if (!ok) return;
      try { await setStepDone(goal.id, index, false); } catch (err) { saveFailed(err); }
      return;
    }
    // ステップが1つできるたびに1段階育つので、毎回大きな演出を出す（js/grow-show.js）
    const from = stepsDone(goal.steps);
    const growing = prepareGrowth(goal.id, goal.flower, from, from + 1,
      { after: from + 1, prefix: "ステップ ", suffix: `/${STEP_COUNT}` });
    try {
      await setStepDone(goal.id, index, true, todayKey());
      growing.show();
    } catch (err) { growing.cancel(); saveFailed(err); show(); }
  }
  dialog.addEventListener("close", () => dialog.remove());
  openDialog(dialog);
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
  let pickedType = "daily";

  const { nameInput, error, fields } = nameAndIconFields({
    placeholder: "例：爪をかまない", pickedIcon, onPickIcon: (key) => { pickedIcon = key; },
  });

  // 絵がそろった花（ready: true）だけを出す。描いている途中の花は、種選びに出さない（2026-12-11 しお決定）
  const seedButtons = FLOWERS.filter((f) => f.ready).map((f) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": f.ready ? f.label : `${f.label}（準備中）`,
    "aria-pressed": String(f.key === pickedFlower), disabled: !f.ready,
    onclick: () => { pickedFlower = f.key; mark(seedButtons, f.key); },
    "data-key": f.key,
  }, f.seedPick
    ? el("img", { class: "seed-img", src: f.seedPick, alt: "", width: 96, height: 96 })
    : el("span", { class: "seed-placeholder" }, "準備中")));

  // 目標タイプ（2026-12-11 しお決定：毎日つづける／挑戦する）。あとから変えられない
  const stepInputs = stepNameInputs();
  const stepsError = el("p", { class: "error", role: "alert" });
  const stepsField = el("div", { class: "field", hidden: true },
    el("p", { class: "label" }, "ステップ"),
    el("div", { class: "step-inputs" }, stepInputs.map(({ row }) => row)),
    stepsError,
    el("p", { class: "hint" }, "1つできるごとに絵が1段階育ち、5つ目で花が咲きます。どの順にできてもかまいません。"),
  );
  const typeButtons = [["daily", "毎日つづける"], ["steps", "挑戦する"]].map(([key, label]) => el("button", {
    type: "button", class: "choice wc-box-s-light type-choice", "aria-pressed": String(key === pickedType), "data-key": key,
    onclick: () => { pickedType = key; mark(typeButtons, key); stepsField.hidden = key !== "steps"; },
  }, label));

  async function submit(event) {
    event.preventDefault();
    const input = { name: nameInput.value, icon: pickedIcon, flower: pickedFlower, type: pickedType };
    if (pickedType === "steps") input.steps = stepInputs.map(({ input: i }) => i.value);
    error.textContent = ""; stepsError.textContent = "";
    const problem = validateGoalInput(input);
    if (problem) {
      // ステップの問題なら、ステップの欄の下に出し、その欄へ移る
      if (pickedType === "steps" && validateGoalInput({ ...input, type: "daily" }) === null) {
        stepsError.textContent = problem;
        (stepInputs.find(({ input: i }) => i.value.trim() === "")?.input ?? stepInputs[0].input).focus();
      } else {
        error.textContent = problem;
        nameInput.focus();
      }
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
      ...fields,
      el("div", { class: "field" }, el("p", { class: "label" }, "まく種"), el("div", { class: "choices seeds" }, seedButtons)),
      el("div", { class: "field" },
        el("p", { class: "label" }, "目標タイプ"),
        el("div", { class: "choices types" }, typeButtons),
        el("p", { class: "hint" }, "毎日つづける：✓した日の合計で育つ。挑戦する：ステップが1つできるごとに育つ。タイプはあとから変えられません。"),
      ),
      stepsField,
    ),
    el("div", { class: "submit-area" }, el("button", { type: "submit", class: "pill-btn wc-pill" }, "種をまく")),
  );
}

/**
 * 「目標の名前」と「アイコン」の欄（目標を作る画面と、目標の設定で共通）
 * @param {{ value?: string, placeholder?: string, pickedIcon: string, onPickIcon: (key: string) => void }} options
 *   value：最初から入れておく名前（目標の設定）。placeholder：空のときにうすく出す例（目標を作る画面）
 * @returns {{ nameInput: HTMLInputElement, error: HTMLElement, fields: Element[] }} fields は画面に並べる2つの欄
 */
function nameAndIconFields({ value = "", placeholder = null, pickedIcon, onPickIcon }) {
  const nameInput = el("input", {
    id: "goal-name", class: "text-input wc-box-s-light", type: "text",
    placeholder, maxlength: NAME_MAX, autocomplete: "off", enterkeyhint: "done",
  });
  nameInput.value = value; // 値は属性ではなく value に入れる（文字としてそのまま入る）
  const error = el("p", { class: "error", role: "alert" });
  const iconButtons = ICONS.map((ic) => el("button", {
    type: "button", class: "choice wc-box-s-light", "aria-label": ic.name,
    "aria-pressed": String(ic.key === pickedIcon),
    onclick: () => { onPickIcon(ic.key); mark(iconButtons, ic.key); },
    "data-key": ic.key,
  }, icon(ic.d)));
  return {
    nameInput, error,
    fields: [
      el("div", { class: "field" }, el("label", { for: "goal-name" }, "目標の名前"), nameInput, error),
      el("div", { class: "field" }, el("p", { class: "label" }, "アイコン"), el("div", { class: "choices icons" }, iconButtons)),
    ],
  };
}

/** ステップの名前の入力欄を5つ作る（①〜⑤）。values を渡すと、その名前を入れておく */
function stepNameInputs(values = []) {
  const MARKS = ["①", "②", "③", "④", "⑤"];
  return MARKS.slice(0, STEP_COUNT).map((m, i) => {
    const input = el("input", {
      id: `step-${i}`, class: "text-input wc-box-s-light", type: "text", maxlength: STEP_NAME_MAX, autocomplete: "off",
      enterkeyhint: i < STEP_COUNT - 1 ? "next" : "done", "aria-label": `${i + 1}つ目のステップ`,
      placeholder: i === 0 ? "例：二重跳び3回" : "",
    });
    input.value = values[i] ?? ""; // 値は属性ではなく value に入れる（文字としてそのまま入る）
    return { input, row: el("div", { class: "step-input" }, el("span", { class: "step-no", "aria-hidden": "true" }, m), input) };
  });
}

/** 選んだボタンだけ aria-pressed="true" にする（見た目も CSS で濃い枠に変わる） */
function mark(buttons, key) {
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.key === key)));
}

// ---- 設定 ----
let endedOpen = false; // 「おわった目標」を開いているか。目標のページから戻っても同じままにする（アプリを開き直すと閉じる）

function renderSettings() {
  const goals = activeGoals();
  const ended = listGoals().filter((g) => g.status === "done");
  const goalLink = (g) => el("a", { class: "item link", href: `#/goal/${encodeURIComponent(g.id)}` }, goalIcon(g.icon), el("span", {}, g.name), icon(CHEVRON));
  return el("div", {},
    el("header", { class: "page-head" }, el("h1", {}, "設定")),
    el("div", { class: "settings" },
      el("section", { "aria-labelledby": "s-goals" },
        el("h2", { id: "s-goals" }, "目標"),
        el("div", { class: "goal-list wc-box" },
          goals.length === 0
            ? el("div", { class: "item" }, el("span", {}, "まだ目標がありません"))
            : goals.map(goalLink),
        ),
        goals.length > 0 ? el("p", { class: "hint list-hint" }, "押すと、名前やアイコンを変えたり、目標を消したりできます。") : null,
      ),
      // 花壇に植えて「おわりにした」目標（1つもなければ出さない）
      ended.length > 0 ? el("section", { "aria-labelledby": "s-ended" },
        // ふえても設定が長くならないよう、ふだんは閉じておき、押すと開く（2026-12-29 しお）
        el("details", { class: "goal-list wc-box", open: endedOpen, ontoggle: (event) => { endedOpen = event.currentTarget.open; } },
          el("summary", { class: "item" }, el("h2", { id: "s-ended" }, "おわった目標"), el("span", { class: "count" }, `${ended.length}個`), icon(UI_ICONS.down)),
          ended.map(goalLink),
          el("p", { class: "hint" }, "花壇に植えて、おわりにした目標です。押すと、ホームに戻したり、消したりできます。"),
        ),
      ) : null,
      dataSection(),
      el("section", { "aria-labelledby": "s-app" },
        el("h2", { id: "s-app" }, "このアプリについて"),
        el("div", { class: "box-body wc-box" },
          el("p", { class: "strong" }, "たねまき手帳 v0.1"),
          el("ul", { class: "notes" }, APP_NOTES.map((note) => el("li", {}, note))),
        ),
      ),
    ),
  );
}

// 「このアプリについて」の注意事項（2026-12-29 しお。データの欄の長い説明文は消して、ここにまとめた）
const APP_NOTES = [
  "記録保持のため、ホーム画面に追加して使うことを推奨します。",
  "記録は端末内に保存され、オフラインでも使用できます。",
  "ファイルを書き出して、バックアップをとることができます。バックアップファイルを読み込むと、現在のデータが置き換わります。",
  "ファイルは暗号化されていません。共有先には十分注意してください。",
];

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
  const { nameInput, error, fields } = nameAndIconFields({
    value: goal.name, pickedIcon, onPickIcon: (key) => { pickedIcon = key; },
  });

  const flower = findFlower(goal.flower);
  const total = totalDays(goal.id);
  const isSteps = goal.type === "steps";
  const stepInputs = isSteps ? stepNameInputs(goal.steps.map((s) => s.name)) : [];
  const stepsError = el("p", { class: "error", role: "alert" });

  async function submit(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await updateGoal(goal.id, { name: nameInput.value, icon: pickedIcon, steps: isSteps ? stepInputs.map(({ input }) => input.value) : undefined });
      location.hash = "#/settings";
      alertBar("変更を保存しました");
    } catch (err) {
      console.error(err);
      const message = err.message || "保存できませんでした。もう一度押してください";
      button.disabled = false;
      if (isSteps && message.includes("ステップ")) { stepsError.textContent = message; stepInputs[0].input.focus(); }
      else { error.textContent = message; nameInput.focus(); }
    }
  }

  const ended = goal.status === "done";
  async function bringBack() {
    try {
      await bringBackGoal(goal.id);
      location.hash = "#/settings";
      alertBar("ホームに戻しました");
    } catch (err) { saveFailed(err); }
  }

  async function remove() {
    // 図鑑は記録から毎回計算するので、目標を消すと図鑑からも消える。咲いていた目標なら、そのことも伝える。花壇に植えた花も消える
    const bloomed = goalBloom(goal, listRecords()) !== null;
    const planted = goal.planted.length > 0;
    const ok = await confirmDialog(
      "この目標を消しますか？",
      `「${goal.name}」と、${isSteps ? `できたステップ${stepsDone(goal.steps)}つの記録` : `✓した記録${total}日分`}が消えます。${bloomed || planted ? `${[bloomed ? "図鑑" : null, planted ? "花壇" : null].filter(Boolean).join("と")}からも消えます。` : ""}元に戻せません。\n残しておきたいときは、先に設定の「書き出す」で保存してください。`,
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
      ...fields,
      isSteps ? el("div", { class: "field" },
        el("p", { class: "label" }, "ステップ"),
        el("div", { class: "step-inputs" }, stepInputs.map(({ row }, i) => {
          const d = goal.steps[i].doneOn;
          row.append(el("span", { class: "step-done" }, d ? `${formatShort(d)}にできた` : ""));
          return row;
        })),
        stepsError,
        el("p", { class: "hint" }, "名前を変えても、できた日はそのまま残ります。できた・取り消しは、ホームの✓から。"),
      ) : null,
      el("div", { class: "field" },
        el("p", { class: "label" }, "まいた種"),
        el("div", { class: "goal-facts wc-box-s-light" },
          el("img", { class: "seed-img small", src: flower.seedPick, alt: flower.label, width: 64, height: 64 }),
          el("div", {},
            el("p", {}, `${formatJa(goal.createdAt)}にまいた`),
            el("p", {}, isSteps ? `挑戦する：ステップ ${stepsDone(goal.steps)}/${STEP_COUNT}` : `✓した日：合計${total}日`),
          ),
        ),
        el("p", { class: "hint" }, "種と目標タイプは、あとから変えられません（育ってきた絵の流れが変わってしまうため）。"),
      ),
    ),
    el("div", { class: "submit-area" }, el("button", { type: "submit", class: "pill-btn wc-pill" }, "変更を保存")),
    ended ? el("div", { class: "danger-area" },
      el("p", { class: "hint" }, "花壇に植えて、おわりにした目標です。ホームに戻すと、また記録できます（花壇の花はそのまま）。"),
      el("button", { type: "button", class: "data-btn wc-box-s wc-soft", onclick: bringBack }, "ホームに戻す"),
    ) : null,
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
      // ✓は「日数」ではなく件数で数える（同じ日に2つの目標に✓すると2件）。最後に記録した日も並べ、古いファイルに気づけるようにする
      const describe = (d) => {
        const { goals, ended, checks, steps, planted, latest } = summarize(d);
        return [
          `目標${goals}個${ended > 0 ? `（うち、おわった目標${ended}個）` : ""}`,
          `✓${checks}件`,
          steps > 0 ? `できたステップ${steps}つ` : null,
          planted > 0 ? `花壇の花${planted}本` : null,
          `最後の記録 ${latest ? formatJa(latest) : "なし"}`,
        ].filter(Boolean).join("・");
      };
      // 花壇ができる前（版1・2）のファイルは、前の周に咲いた花を花壇に植えた形にして読む。花壇の花がふえるので、先に伝える
      const oldFile = data.version < 3 && summarize(data).planted > 0
        ? "\n花壇ができる前のファイルなので、前の周までに咲いた花は、花壇に植えた形で入ります。" : "";
      const ok = await confirmDialog(
        "読み込んで上書きしますか？",
        `ファイルの中身${data.exportedAt ? `（${formatJa(data.exportedAt)}に書き出し）` : ""}：${describe(data)}\n今のデータ：${describe(snapshot())}${oldFile}\n今のデータは置きかわり、元に戻せません。残しておきたいときは、先に「書き出す」で保存してください。`,
        "上書きする",
      );
      if (!ok) { status.textContent = "読み込みをやめました"; return; }
      await replaceData(data);
      // 「最後に書き出した日」も、読み込んだファイルの日に合わせる。
      // なぜ：前のデータの日付のままだと、ホームの「書き出しのお知らせ」が、出なくてよいときに出たり、必要なときに出なかったりするため
      if (data.exportedAt) localStorage.setItem(LAST_EXPORT_KEY, data.exportedAt);
      else localStorage.removeItem(LAST_EXPORT_KEY);
      localStorage.removeItem(SNOOZE_KEY);
      show();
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
    openDialog(dialog);
  });
}

/**
 * 小さな画面（<dialog>）を開く。注目（フォーカス）は、最初のボタンではなく画面そのものに置く。
 * なぜ：<dialog> は開くと最初のボタンに注目が移り、まだ押していないのに選ばれて見えるため
 */
function openDialog(dialog) {
  dialog.tabIndex = -1;
  document.body.appendChild(dialog);
  dialog.showModal();
  dialog.focus();
}

// iPhone の Safari は、指でふれたことを受け取る先がないと、押しているあいだの見た目（css の :active）を出さないことがある。
// 何もしない受け取り先を1つ置いて、押したときに枠が濃くなるようにする
document.addEventListener("touchstart", () => {}, { passive: true });

// ---- オフライン用の仕組み（Service Worker）を登録する ----
// http://localhost か https のときだけ動く。ファイルをダブルクリックで開いたとき（file://）は動かない
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service Worker を登録できませんでした", err));
  });
}
