// sample.html から読み込む（HTML の中に直接書くと CSP で止まるため、ファイルに分けた）
import { put, openDb } from "../js/db.js";
import { todayKey, addDays } from "../js/date.js";

const msg = document.getElementById("msg");
document.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", async () => {
  const days = Number(btn.dataset.days);
    const flower = btn.dataset.flower ?? "alstroemeria";
  const today = todayKey();
  // 合計3日は「今日を含む3日」、それ以外は「昨日までの n 日」（今日の✓を自分で押して確かめられるように）
  const start = days === 3 ? 0 : 1;
  const id = `sample-${Date.now().toString(36)}`;
  try {
    await openDb();
    await put("goals", { id, name: `見本：合計${days}日`, icon: "book", type: "daily", flower, createdAt: addDays(today, -(days + start)), status: "growing", order: Date.now() });
    for (let i = start; i < days + start; i++) {
      const date = addDays(today, -i);
      await put("records", { id: `${id}:${date}`, goalId: id, date, done: true, memo: "" });
    }
    msg.textContent = `「見本：合計${days}日」を足しました。下のリンクからホームを開いてください。`;
  } catch (err) {
    msg.textContent = `足せませんでした：${err.message}`;
  }
}));
