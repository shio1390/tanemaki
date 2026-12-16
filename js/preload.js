// 絵の先読み：カレンダーで目標を切り替えたときに、絵がちらつかないようにする仕組み。
//
// なぜちらつくか：画面を描き直すと <img> が新しく作られ、絵の読み込みと「デコード」
// （圧縮された webp を、画面に出せる点の並びに広げる作業）が終わるまで、一瞬なにも出ないため。
// どうするか：
//   1. 起動したときに、カレンダーで使う絵を先に読んでデコードし、手元に持っておく（warm）
//   2. カレンダーを描き直すときは、新しい画面の絵がそろってから入れ替える（imagesReady）
//
// 持っておく絵は「目標ごとの今の絵」と「その花のスタンプ」だけにする。
// iPhone は使えるメモリが少なく、600×600 の絵は1枚デコードすると約1.4MB になるので、全部の絵は持たない。

/** 読んだ絵（場所 → 絵）。持っていないと、端末がデコードした絵を捨ててしまうことがある */
const kept = new Map();

/**
 * 絵を先に読んでおく。同じ絵は1回だけ読む
 * @param {string[]} srcs 絵の場所
 */
export function warm(srcs) {
  for (const src of srcs) {
    if (kept.has(src)) continue;
    const img = new Image();
    img.src = src;
    img.decode().catch(() => kept.delete(src)); // 読めなかったら、次にもう一度読む
    kept.set(src, img);
  }
}

/**
 * 画面の中の絵が、すべて出せる状態になるまで待つ。遅いときは待ちすぎない
 * @param {Element} node これから出す画面
 * @param {number} maxMs 待つ最大の時間（ミリ秒）
 */
export function imagesReady(node, maxMs) {
  const decoding = [...node.querySelectorAll("img")].map((img) => img.decode().catch(() => {}));
  const timeout = new Promise((resolve) => setTimeout(resolve, maxMs));
  return Promise.race([Promise.all(decoding), timeout]);
}
