// 長い日本語を「文の切れ目」で折り返すための道具（2026-12-18 しお「適切な改行を」）。
// なぜ：日本語はどの文字の間でも改行できるので、そのままだと「下書きを描 / く」のように
//       言葉の途中で折れて読みにくい。言葉のまとまり（「下書きを / 描く」）の間だけで折れるようにする。
// しくみ：ブラウザの Intl.Segmenter で単語に分け、助詞（を・の など）や送りがなを前の言葉にくっつける。
//         まとまりの間に <wbr>（ここで改行してよい印）を入れ、CSS の word-break: keep-all でほかの場所では折らない。
//         1つのまとまりが枠より長いときだけ、CSS の overflow-wrap: anywhere で途中でも折る。
import { el } from "./dom.js";

const HIRAGANA = /^[\u3041-\u309F]+$/;      // ひらがなだけ
const KATAKANA = /^[\u30A0-\u30FF]+$/;      // カタカナだけ（ー を含む）
const KANJI_END = /[\u3400-\u9FFF々]$/;      // 漢字で終わる
const KANJI_START = /^[\u3400-\u9FFF々]/;    // 漢字で始まる
const DIGIT_END = /[0-9０-９]$/;

/**
 * 文を、改行してよいまとまりに分ける。例："下書きを描く" → ["下書きを", "描く"]
 * Intl.Segmenter がない古いブラウザでは、分けずにそのまま返す
 * @returns {string[]}
 */
export function splitPhrases(text) {
  if (typeof Intl === "undefined" || !Intl.Segmenter) return [text];
  const words = [...new Intl.Segmenter("ja", { granularity: "word" }).segment(text)].map((s) => s.segment);
  const phrases = [];
  for (const w of words) {
    const prev = phrases.length ? phrases[phrases.length - 1] : null;
    const lastWord = prev === null ? "" : prev.last;
    const attach = prev !== null && (
      (HIRAGANA.test(w) && w.length <= 2) ||                 // を・の・て・する などの短いひらがなは前にくっつける
      (KATAKANA.test(w) && KATAKANA.test(lastWord)) ||        // トルコ + キキョウ
      (KANJI_START.test(w) && KANJI_END.test(lastWord)) ||    // 二重 + 跳（漢字が続くときは1つの言葉）
      (KANJI_START.test(w) && DIGIT_END.test(lastWord)) ||    // 10 + 回
      /^[\s、。・，．！？!?）」』]+$/.test(w)                    // 句読点やとじかっこは前の行に残す
    );
    if (attach) { prev.text += w; prev.last = w; } else phrases.push({ text: w, last: w });
  }
  return phrases.map((p) => p.text);
}

/** 文を、まとまりの間にだけ <wbr> をはさんだ中身にする。el() の子にそのまま渡せる。CSS に .phrased を付ける */
export function phrased(text) {
  return splitPhrases(text).flatMap((p, i) => (i === 0 ? [p] : [el("wbr"), p]));
}
