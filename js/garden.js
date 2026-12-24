// 花壇の計算（2026-12-21 しお決定。くわしくは docs/requirements.md「花壇」）。
// 図鑑とちがい、花壇は「自分で植えた」ときだけ花がふえる。植えたことは✓の記録から計算できないので、
// 目標の中に「植えた花」の一覧（planted）を保存する。1つは { on: 植えた日 YYYY-MM-DD, x, y }。
// x・y は花壇の中の、花の絵の真ん中の場所（幅 GARDEN_WIDTH の花壇の pt）。自分で場所を選んで植える（2026-12-21 しお）。
// 花壇ができる前の花だけは場所がない（null）ので、植えた順に自動で並べる（植えかえれば場所が決まる）。
// ここは保存も画面も触らない「計算だけ」の場所。
import { goalBloom } from "./zukan.js";
import { CYCLE_DAYS } from "./growth.js";
import { stepsDone, STEP_COUNT } from "./steps.js";

// 目標の状態。growing＝ホームにある／done＝植えておわりにした（ホーム・カレンダーには出さない。図鑑と花壇には残る）
export const GOAL_STATUSES = ["growing", "done"];

export const GARDEN_WIDTH = 360; // 花壇の幅（pt）。画面には % で置くので、端末の幅が変わっても並びは同じ
export const GARDEN_BRICK = GARDEN_WIDTH / 16; // 枠のレンガ1個（22.5pt）。横は16個
export const GARDEN_STEP = GARDEN_BRICK * 5; // 花壇の高さはレンガ5個ぶんずつ広げる（左右のレンガは5個1組の絵のくり返しなので、半端な高さだとつぶれて正方形に見えない）
export const GARDEN_MIN_HEIGHT = GARDEN_STEP * 4; // 花壇の高さの最小（450pt）。花がふえて下まで植わったら、下へ広げる
export const GARDEN_ROOM_BELOW = 140; // いちばん下の花の下に、少なくとも空けておく広さ（次の花を植える場所）
export const GARDEN_MAX_HEIGHT = 5000; // 場所の y の上限（読み込みの点検用）

/** 咲いた回数（毎日つづける＝合計30日・60日…の数、挑戦する＝5つできたら1） */
export function bloomCount(goal, records) {
  return goalBloom(goal, records)?.blooms.length ?? 0;
}

/**
 * まだ植えていない花があるか（ホームで✓の代わりに「花壇に植える」を出すか）。
 * 植えた数が咲いた回数より少ないとき。おわった目標（done）は出さない
 */
export function canPlant(goal, records) {
  if (goal.status === "done") return false;
  return bloomCount(goal, records) > (goal.planted ?? []).length;
}

// 同じ目標の2回目・3回目…に植えた花は大きくする（2026-12-21 しお：2周目の花は大きく）。4回目からは同じ大きさ
export const REPEAT_SCALES = [1, 1.2, 1.35, 1.5];

/** 同じ目標の何回目に植えた花か（0＝1回目）から、大きさの倍率 */
export function repeatScale(n) {
  return REPEAT_SCALES[Math.min(n, REPEAT_SCALES.length - 1)];
}

/**
 * 花壇に植わっている花の一覧。1回植えた＝1本（同じ目標で2回植えれば2本）。
 * おわった目標の花も入る。目標を消すと、その花も消える。
 * @param {object[]} goals 目標（作った順）
 * @returns {{ key: string, goal: object, flower: string, plantedOn: string, spot: {x:number,y:number}|null, n: number }[]}
 *   植えた日が古い順（同じ日なら目標を作った順）。n は同じ目標の何回目か（0＝1回目）。spot は自分で選んだ場所（なければ null）
 */
export function gardenFlowers(goals) {
  const list = [];
  goals.forEach((goal, index) => {
    (goal.planted ?? []).forEach((p, n) => {
      list.push({ key: `${goal.id}:${n}`, goal, flower: goal.flower, plantedOn: p.on, spot: p.x === null || p.x === undefined ? null : { x: p.x, y: p.y }, index, n });
    });
  });
  list.sort((a, b) => a.plantedOn.localeCompare(b.plantedOn) || a.index - b.index || a.n - b.n);
  return list.map(({ key, goal, flower, plantedOn, spot, n }) => ({ key, goal, flower, plantedOn, spot, n }));
}

/**
 * 花壇ができる前の目標（planted がない）に、最初の1回だけ「植えた日」を入れる（2026-12-21 しお決定）。
 * ・毎日つづける：もう次の周へ進んでいる花（合計31日以上なら1周目の花、61日以上なら2周目の花まで）は、
 *   咲いた日に植えたことにする。今ちょうど咲いている花（合計30日・60日…）は、ホームで自分で植える
 * ・挑戦する：咲いていても自分で植える（空の一覧）
 * @returns {{ on: string, x: null, y: null }[]} 植えた花の一覧（場所はなし＝自動で並べる）
 */
export function legacyPlanted(goal, records) {
  if (goal.type === "steps") return [];
  const bloom = goalBloom(goal, records);
  if (!bloom) return [];
  const total = records.filter((r) => r.goalId === goal.id && r.done).length;
  const passed = Math.floor((total - 1) / CYCLE_DAYS); // 次の周へ進んだ花の数
  return bloom.blooms.slice(0, passed).map((on) => ({ on, x: null, y: null }));
}

/**
 * 押した場所を、花壇の中に収まる場所にする（花の絵の半分より外へ出ないように）。小数は1けたに丸める
 * @param {number} size 花の絵の大きさ（pt）
 */
export function clampSpot(x, y, size, height) {
  const m = size * 0.3;
  return {
    x: round(Math.min(Math.max(x, m), GARDEN_WIDTH - m)),
    y: round(Math.min(Math.max(y, m), Math.min(height, GARDEN_MAX_HEIGHT) - m)),
  };
}

/**
 * 花壇の中の花の置き場所（絵の左上と大きさ）と、花壇の高さ。
 * 自分で選んだ場所（spot）がある花はそこに、ない花（花壇ができる前の花）は植えた順に自動で並べる。
 * 重なり順：上（奥）にある花から描き、下（手前）の花ほどあとに描く
 * @param {{ size: number, spot: {x:number,y:number}|null }[]} items
 * @returns {{ positions: { x: number, y: number, size: number }[], height: number, order: number[] }}
 */
export function placeGarden(items) {
  const autoItems = items.map((it, i) => ({ ...it, i })).filter((it) => !it.spot);
  const auto = layoutGarden(autoItems, GARDEN_WIDTH);
  const positions = [];
  autoItems.forEach((it, k) => { positions[it.i] = auto.positions[k]; });
  items.forEach((it, i) => {
    if (it.spot) positions[i] = { x: round(it.spot.x - it.size / 2), y: round(it.spot.y - it.size / 2), size: it.size };
  });
  const bottom = Math.max(0, ...positions.map((p) => p.y + p.size));
  const height = Math.max(GARDEN_MIN_HEIGHT, Math.ceil((bottom + GARDEN_ROOM_BELOW) / GARDEN_STEP) * GARDEN_STEP);
  const order = positions.map((p, i) => i).sort((a, b) => (positions[a].y + positions[a].size) - (positions[b].y + positions[b].size) || a - b);
  return { positions, height, order };
}

/** 挑戦する目標が咲いたか（5つ全部できたか） */
export function stepsBloomed(goal) {
  return goal.type === "steps" && stepsDone(goal.steps) === STEP_COUNT;
}

// ---- 花壇の並べ方 ----

/**
 * 花壇の中の花の置き場所を決める（植えた順に、左上から右へ、少し重ねてぎっちり並べる）。
 * 段ごとに半分ずらし、位置を少しだけゆらして、手で植えたように見せる（ゆれは毎回同じ。番号から決める）。
 * @param {{ size: number }[]} items 花ごとの大きさ（pt。花の種類で変わる）
 * @param {number} width 花壇の幅（pt）
 * @returns {{ positions: { x: number, y: number, size: number }[], height: number }} x・y は絵の左上
 */
export function layoutGarden(items, width, { overlapX = 0.62, overlapY = 0.5 } = {}) {
  const rows = [];
  let row = [];
  let used = 0;
  for (const item of items) {
    const step = item.size * overlapX;
    if (row.length > 0 && used + step > width - item.size * (1 - overlapX)) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(item);
    used += step;
  }
  if (row.length > 0) rows.push(row);

  const positions = [];
  let y = 0;
  let height = 0;
  let i = 0;
  rows.forEach((r, ri) => {
    const rowWidth = r.reduce((s, it) => s + it.size * overlapX, 0) + r[r.length - 1].size * (1 - overlapX);
    const shift = ri % 2 === 1 ? Math.min(r[0].size * overlapX * 0.5, (width - rowWidth) / 2) : 0;
    let x = Math.max(0, (width - rowWidth) / 2 + (ri % 2 === 1 ? shift / 2 : -shift / 2));
    const rowSize = Math.max(...r.map((it) => it.size));
    for (const it of r) {
      const jx = wobble(i, 1) * it.size * 0.06;
      const jy = wobble(i, 2) * it.size * 0.06;
      const px = Math.min(Math.max(0, x + jx), width - it.size);
      const py = Math.max(0, y + (rowSize - it.size) / 2 + jy);
      positions.push({ x: round(px), y: round(py), size: it.size });
      height = Math.max(height, py + it.size);
      x += it.size * overlapX;
      i++;
    }
    y += rowSize * overlapY;
  });
  return { positions, height: round(height) };
}

// -1〜1 のゆれ。番号から毎回同じ値を出す（並べ直しても位置が変わらないように）
function wobble(i, salt) {
  const s = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
function round(n) {
  return Math.round(n * 10) / 10;
}
