// sample.html から読み込む（HTML の中に直接書くと CSP で止まるため、ファイルに分けた）
import { put, openDb } from "../js/db.js";
import { todayKey, addDays } from "../js/date.js";

const msg = document.getElementById("msg");
document.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", async () => {
  if (btn.dataset.steps) return addStepsSample(Number(btn.dataset.steps), btn.dataset.flower);
  if (btn.dataset.garden) return addGardenSample();
  const days = Number(btn.dataset.days);
    const flower = btn.dataset.flower ?? "alstroemeria";
  const today = todayKey();
  // 合計3日は「今日を含む3日」、それ以外は「昨日までの n 日」（今日の✓を自分で押して確かめられるように）
  const start = days === 3 ? 0 : 1;
  const id = `sample-${Date.now().toString(36)}`;
  try {
    await openDb();
    await put("goals", { id, name: `見本：合計${days}日`, icon: "book", type: "daily", flower, createdAt: addDays(today, -(days + start)), status: "growing", order: Date.now(), randomFrom: 1 });
    for (let i = start; i < days + start; i++) {
      const date = addDays(today, -i);
      await put("records", { id: `${id}:${date}`, goalId: id, date, done: true, memo: "" });
    }
    msg.textContent = `「見本：合計${days}日」を足しました。下のリンクからホームを開いてください。`;
  } catch (err) {
    msg.textContent = `足せませんでした：${err.message}`;
  }
}));

// 挑戦する目標の見本：前から n 個のステップを、少しずつ前の日にできたことにする
async function addStepsSample(n, flower) {
  const today = todayKey();
  const names = ["二重跳び3回", "二重跳び10回", "あやとび10回", "ハヤブサ1回", "ハヤブサ10回"];
  const steps = names.map((name, i) => ({ name, doneOn: i < n ? addDays(today, -(n - i) * 3) : null }));
  const id = `sample-${Date.now().toString(36)}`;
  try {
    await openDb();
    await put("goals", { id, name: n >= 5 ? "見本：なわとびハヤブサ" : n >= 4 ? "見本：さかあがり" : "見本：ハヤブサ", icon: "shoe", type: "steps", flower, createdAt: addDays(today, -(n * 3 + 2)), status: "growing", order: Date.now(), steps });
    msg.textContent = `挑戦するの見本（ステップ${n}/5）を足しました。下のリンクからホームを開いてください。`;
  } catch (err) {
    msg.textContent = `足せませんでした：${err.message}`;
  }
}

// 花壇の見本：花壇に植えて「おわりにした」毎日つづけるの目標を5つ（2〜3回咲いて、そのたびに植えた）
async function addGardenSample() {
  const today = todayKey();
  const kinds = [["alstroemeria", 3], ["gerbera", 3], ["sweetpea", 2], ["sunflower", 2], ["lisianthus", 2]];
  try {
    await openDb();
    for (const [k, [flower, times]] of kinds.entries()) {
      const id = `sample-g${k}-${Date.now().toString(36)}`;
      const days = times * 30;
      const start = addDays(today, -(days + k + 1));
      const planted = [];
      for (let i = 0; i < days; i++) {
        const date = addDays(start, i);
        await put("records", { id: `${id}:${date}`, goalId: id, date, done: true, memo: "" });
        if ((i + 1) % 30 === 0) planted.push({ on: date, x: null, y: null }); // 場所なし＝自動で並べる（花壇ができる前の花と同じ）
      }
      await put("goals", { id, name: `見本：花壇${k + 1}`, icon: "cup", type: "daily", flower, createdAt: start, status: "done", order: Date.now() + k, planted });
    }
    msg.textContent = "花壇の見本（12本）を足しました。下のリンクから花壇を開いてください（ホームには出ません）。";
  } catch (err) {
    msg.textContent = `足せませんでした：${err.message}`;
  }
}
