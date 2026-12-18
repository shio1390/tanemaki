import { test, equal } from "./test-lib.js";
import { splitPhrases } from "../js/phrase.js";

// Intl.Segmenter の分け方はブラウザで少し違うことがあるので、つなげると元の文に戻ることと、よくある形だけを確かめる
test("splitPhrases：つなげると元の文に戻る", () => {
  for (const t of ["トルコキキョウのつぼみを描く", "二重跳び10回", "abc", ""]) equal(splitPhrases(t).join(""), t);
});
test("splitPhrases：助詞は前の言葉にくっつく（下書きを／描く）", () => equal(splitPhrases("下書きを描く"), ["下書きを", "描く"]));
test("splitPhrases：カタカナや数と単位は途中で分けない", () => {
  equal(splitPhrases("トルコキキョウのつぼみを描く")[0], "トルコキキョウの");
  equal(splitPhrases("ハヤブサ10回"), ["ハヤブサ", "10回"]);
});
