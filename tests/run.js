// index.html から読み込む（HTML の中に直接書くと CSP で止まるため、ファイルに分けた）
// テストのファイルを足したら、ここに import を1行足す
import "./growth.test.js";
import "./backup.test.js";
import "./date.test.js";
import "./reminder.test.js";
import "./zukan.test.js";
import "./steps.test.js";
import "./flowers.test.js";
import "./phrase.test.js";
import "./garden.test.js";
import { report } from "./test-lib.js";
report();
