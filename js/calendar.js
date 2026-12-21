// カレンダー画面：目標ごとの月カレンダー。
// 上に今の絵（200pt）と「〇日目・芽」、下に月のマス。✓した日にはその日の段階のスタンプ。
// 押し忘れた日は2日前まで、水彩の輪を押して記録できる（3日前より前は押せない）。
import { el, icon } from "./dom.js";
import { todayKey, fromKey, monthWeeks } from "./date.js";
import { goalIcon, UI_ICONS } from "./icons.js";
import { stageImage, STAGES } from "./flowers.js";
import { growth, growsOnNextCheck } from "./growth.js";
import { prepareCheckGrowth, takeArrived } from "./grow-show.js";
import { stamp as stampOf, stampImage } from "./stamp.js";
import { activeGoals, isDone, totalDays, toggleDone, canRecord } from "./store.js";
import { STEP_COUNT, stepsDone, nextStep } from "./steps.js";
import { phrased } from "./phrase.js";

const WEEK = ["月", "火", "水", "木", "金", "土", "日"];

// 画面を描き直しても、見ていた目標と月を覚えておく
let goalId = null;
let month = null; // { y, m }
// 今月を見ているあいだは true。日付が月をまたいだら、表示も新しい月へ進める（過去の月を見ているときは動かさない）
let followThisMonth = true;

/** ホームの7日の行から：その目標のカレンダーを今月で開く */
export function openGoalInCalendar(id) {
  goalId = id;
  month = null;
  followThisMonth = true;
}

/**
 * カレンダーで出す絵の一覧（起動したときに先読みする。js/preload.js）
 * ・目標ごとの今の絵：✓前のシルエットと✓後のイラストの2枚（挑戦する目標はイラストだけ）
 * ・その花のスタンプ6段階：月を戻すと前の段階のスタンプも出るため
 * 例：目標が2つ（合計3日の芽・合計10日の葉、花は別々）なら 2＋2＋6＋6 ＝ 16枚
 */
export function calendarImages(goals) {
  const srcs = new Set();
  for (const goal of goals) {
    if (goal.type === "steps") {
      srcs.add(stageImage(goal.flower, stepsDone(goal.steps), false));
    } else {
      const stage = growth(totalDays(goal.id)).stage;
      srcs.add(stageImage(goal.flower, stage, true));
      srcs.add(stageImage(goal.flower, stage, false));
    }
    STAGES.forEach((_, i) => srcs.add(stampImage(goal.flower, i)));
  }
  return [...srcs];
}

/**
 * @param {(err: Error) => void} onSaveFailed 保存に失敗したときに呼ぶ
 */
export function renderCalendar(onSaveFailed) {
  const goals = activeGoals(); // 花壇に植えて「おわりにした」目標は出さない（図鑑・花壇には残る）
  const today = todayKey();
  if (goals.length === 0) {
    return el("div", {},
      el("header", { class: "page-head" }, el("h1", {}, "カレンダー")),
      el("p", { class: "coming wc-box" }, "目標をつくると、ここにカレンダーが出ます。"),
    );
  }
  let index = goals.findIndex((g) => g.id === goalId);
  if (index < 0) index = 0;
  const goal = goals[index];
  goalId = goal.id;
  const t = fromKey(today);
  const thisMonth = { y: t.getFullYear(), m: t.getMonth() + 1 };
  if (!month || (followThisMonth && (month.y !== thisMonth.y || month.m !== thisMonth.m))) month = thisMonth;
  const isThisMonth = month.y === thisMonth.y && month.m === thisMonth.m;

  const rerender = () => document.dispatchEvent(new Event("tanemaki:rerender"));
  const moveGoal = (step) => { goalId = goals[(index + step + goals.length) % goals.length].id; rerender(); };
  const moveMonth = (step) => {
    const d = new Date(month.y, month.m - 1 + step, 1, 12);
    month = { y: d.getFullYear(), m: d.getMonth() + 1 };
    followThisMonth = month.y === thisMonth.y && month.m === thisMonth.m;
    rerender();
  };
  const backToThisMonth = () => { month = thisMonth; followThisMonth = true; rerender(); };

  // ---- 上：目標の切り替え ----
  const head = el("header", { class: "cal-head" },
    el("button", { type: "button", class: "icon-btn", "aria-label": "前の目標", onclick: () => moveGoal(-1), disabled: goals.length < 2 }, icon(UI_ICONS.back)),
    el("div", { class: "cal-title" },
      el("h1", {}, goalIcon(goal.icon), el("span", {}, goal.name)),
      el("div", { class: "dots", "aria-label": `${goals.length}つ中${index + 1}つ目の目標` },
        goals.map((g, i) => el("span", { class: i === index ? "on" : "" }))),
    ),
    el("button", { type: "button", class: "icon-btn", "aria-label": "次の目標", onclick: () => moveGoal(1), disabled: goals.length < 2 }, icon(UI_ICONS.forward)),
  );

  // ---- 今の絵と日数（挑戦する目標は、今の絵とステップの数） ----
  const isSteps = goal.type === "steps";
  const total = totalDays(goal.id);
  const g = growth(total);
  const doneToday = isDone(goal.id, today);
  const next = g.daysToNext === null ? "" : `${STAGES[g.stage + 1].name}まで あと${g.daysToNext}日`;
  const stepStage = isSteps ? stepsDone(goal.steps) : 0;
  const nextName = isSteps ? nextStep(goal.steps)?.name : null;
  const picture = isSteps
    ? el("section", { class: "cal-picture", "aria-label": "今の絵" },
      el("div", { class: "pic" },
        el("img", { class: takeArrived(goal.id) ? "arrive" : null, src: stageImage(goal.flower, stepStage, false), alt: STAGES[stepStage].name, width: 200, height: 200 }),
      ),
      // 1行目「ステップ 4/5 · ふくらんだつぼみ」、2行目「次：〇〇」に分ける（長いステップ名でも行の途中で折れないように）
      el("p", { class: "days" }, "ステップ ", el("strong", {}, String(stepStage)), `/${STEP_COUNT} · ${STAGES[stepStage].name}`),
      nextName ? el("p", { class: "cycle-days step-next phrased" }, "次：", el("wbr"), phrased(nextName)) : null,
    )
    : el("section", { class: "cal-picture", "aria-label": "今の絵" },
      el("div", { class: "pic" },
        el("img", { class: takeArrived(goal.id) ? "arrive" : null, src: stageImage(goal.flower, g.stage, !doneToday), alt: STAGES[g.stage].name, width: 200, height: 200 }),
        el("span", { class: "cycle" }, `${g.cycle}周目`),
      ),
      // 合計の日数と、今の周の中の日数を並べる（例：合計31日・2周目の1日目）
      el("p", { class: "days" }, "合計 ", el("strong", {}, String(total)), " 日"),
      el("p", { class: "cycle-days" }, total === 0 ? `${STAGES[g.stage].name}　` : `${g.cycle}周目の${g.day}日目 · ${STAGES[g.stage].name}　`, el("span", { class: "next" }, next)),
    );

  // 横にスワイプして目標を切り替える（指を40px以上、横に動かしたとき）
  let startX = null, startY = null;
  picture.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  picture.addEventListener("touchend", (e) => {
    if (startX === null || goals.length < 2) return;
    const dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
    startX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) moveGoal(dx < 0 ? 1 : -1);
  });

  // ---- 月のマス ----
  const weeks = monthWeeks(month.y, month.m);
  // 押せるマスはどれも「押すと合計が1日ふえる」ので、育つ日かどうかはどのマスでも同じ。先に1回だけ計算しておく
  const grows = !isSteps && growsOnNextCheck(total);
  const grid = el("div", { class: "cal-grid wc-box" },
    el("div", { class: "week head" }, WEEK.map((w) => el("span", {}, w))),
    weeks.map((week) => el("div", { class: "week" }, week.map((key) => dayCell(goal, key, today, grows, onSaveFailed)))),
  );

  // 6週ある月は、絵とマスをもう少し小さくして、iPhone でスクロールせずに収める
  return el("div", { class: `cal-screen${weeks.length > 5 ? " six-weeks" : ""}` },
    head,
    picture,
    el("section", { class: "cal-month", "aria-label": `${month.y}年${month.m}月のカレンダー` },
      el("div", { class: "month-nav" },
        el("button", { type: "button", class: "icon-btn", "aria-label": "前の月", onclick: () => moveMonth(-1) }, icon(UI_ICONS.back)),
        el("div", { class: "month-title" },
          el("h2", {}, `${month.y}年${month.m}月`),
          isThisMonth ? null : el("button", { type: "button", class: "to-this-month", onclick: backToThisMonth }, "今月へ"),
        ),
        el("button", { type: "button", class: "icon-btn", "aria-label": "次の月", onclick: () => moveMonth(1) }, icon(UI_ICONS.forward)),
      ),
      grid,
      el("p", { class: "cal-hint" }, isSteps
        ? ["ステップができた日に、その段階のスタンプが出ます。", el("br"), "記録はホームの✓から。"]
        : "輪のついた日は、押すと記録できます（2日前まで）。"),
    ),
  );
}

/**
 * 1日のマス
 * @param {boolean} grows 押すと次の段階へ育つ日か（輪の色を変える）
 */
function dayCell(goal, key, today, grows, onSaveFailed) {
  if (!key) return el("div", { class: "cell empty" });
  const num = fromKey(key).getDate();
  if (goal.type === "steps") return stepsDayCell(goal, key, today, num);
  const done = isDone(goal.id, key);
  const editable = canRecord(key, today);
  const cls = `cell${key === today ? " today" : ""}${key > today ? " future" : ""}`;
  const numEl = el("span", { class: "num" }, String(num));
  let mark = null;
  let label = "";
  if (done) {
    const stage = growth(totalDays(goal.id, key)).stage;
    label = STAGES[stage].name;
    mark = stampOf(goal.flower, stage);
  } else if (editable) {
    // ✓すると次の段階へ育つ日は、輪の色を少し変える（design.md「育つ日の✓」）
    mark = el("span", { class: `ring wc-ring${grows ? " grows" : ""}` });
  }
  // 2日前までは、マスのどこを押しても記録をつけたり外したりできる（日付の数字を押してもよい）
  if (editable) {
    return el("button", {
      type: "button", class: `${cls} cell-btn`, "aria-pressed": String(done),
      "aria-label": done ? `${num}日：${label}（押すと✓を外す）` : key === today ? `${num}日（今日）を記録する` : `${num}日の記録をあとからつける`,
      onclick: (e) => toggle(e, goal, key, onSaveFailed),
    }, numEl, mark);
  }
  return el("div", { class: cls },
    numEl,
    done ? el("span", { role: "img", "aria-label": `${num}日：${label}` }, mark) : null,
  );
}

async function toggle(event, goal, key, onSaveFailed) {
  const button = event.currentTarget; // await のあとは event.currentTarget が空になるので先に取っておく
  button.disabled = true; // 二度押しを防ぐ
  // この✓で上の大きな絵（今の段階）が次の段階へ育つなら、大きな演出を出す（✓を外すときは出さない。js/grow-show.js）
  // 例：合計6日（芽）のとき、昨日のマスを押して7日になる → 葉に育つ
  const growing = prepareCheckGrowth(goal, totalDays(goal.id), isDone(goal.id, key));
  try {
    await toggleDone(goal.id, key);
    growing?.show();
  } catch (err) {
    growing?.cancel();
    button.disabled = false; // 失敗したら、その場でもう一度押せるように戻す
    onSaveFailed(err);
  }
}

/** 挑戦する目標の日のマス：ステップができた日だけ、その日の段階のスタンプ（ここでは押せない） */
function stepsDayCell(goal, key, today, num) {
  const names = goal.steps.filter((s) => s.doneOn === key).map((s) => s.name);
  let mark = null;
  if (names.length > 0) {
    const stage = stepsDone(goal.steps, key);
    mark = el("span", { role: "img", "aria-label": `${num}日：${names.join("・")}（${STAGES[stage].name}）` }, stampOf(goal.flower, stage));
  }
  return el("div", { class: `cell${key === today ? " today" : ""}${key > today ? " future" : ""}` },
    el("span", { class: "num" }, String(num)),
    mark,
  );
}
