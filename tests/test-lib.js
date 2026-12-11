// とても小さなテストの道具。ブラウザで tests/index.html を開くと、結果が一覧で出る。
const results = [];
export function test(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, message: e.message }); }
}
export function equal(actual, expected, label = "") {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label} 期待 ${b} ／ 実際 ${a}`);
}
export function throws(fn, label = "") {
  try { fn(); } catch { return; }
  throw new Error(`${label} エラーになるはずが、ならなかった`);
}
export function report() {
  const list = document.getElementById("results");
  for (const r of results) {
    const li = document.createElement("li");
    li.className = r.ok ? "ok" : "ng";
    li.textContent = `${r.ok ? "OK" : "NG"}  ${r.name}${r.ok ? "" : " … " + r.message}`;
    list.appendChild(li);
  }
  const ng = results.filter((r) => !r.ok).length;
  const sum = document.getElementById("summary");
  sum.textContent = ng === 0 ? `すべて OK（${results.length}件）` : `${ng}件が NG（全${results.length}件）`;
  sum.className = ng === 0 ? "ok" : "ng";
  document.title = sum.textContent;
}
