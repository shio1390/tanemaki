// 起動の画面（ロゴと「たねまき手帳」）を消すところ。
//
// 出すほうは index.html と css だけで行う（JavaScript を待たずに、いちばん先に見えるように）。
// ここでは、最初の画面が描けたあとに、ふわっと消す。
import { imagesReady } from "./preload.js";

const MIN_MS = 800; // アプリを開いてから、最低これだけは出しておく（0.1秒だけ光って消えると、ちらつきに見えるため）
const WAIT_READY_MS = 500; // 最初の画面の絵と書体を待つ最大の時間。遅いときは待たずに消す
const FADE_MS = 300; // 消えるときの長さ（css の .splash.closing と合わせる）

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 最初の画面を描いたあと（記録を読めなかったときも）に1回呼ぶ
 * @param {Element} screen 最初の画面が入っている要素
 */
export async function hideSplash(screen) {
  const splash = document.getElementById("splash");
  if (!splash) return;
  await Promise.all([
    // performance.now() は「ページを開きはじめてからの時間」。読み込みに 0.8 秒以上かかったときは、よけいに待たない
    wait(Math.max(0, MIN_MS - performance.now())),
    imagesReady(screen, WAIT_READY_MS),
    Promise.race([document.fonts?.ready, wait(WAIT_READY_MS)]),
  ]);
  splash.classList.add("closing");
  await wait(FADE_MS);
  splash.remove();
}
