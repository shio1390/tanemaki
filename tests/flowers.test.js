import { test, equal } from "./test-lib.js";
import { FLOWERS, flowerByKey, findFlower, stageImage } from "../js/flowers.js";

test("flowerByKey：ある花はその花、ない花は null", () => { equal(flowerByKey("gerbera").name, "ガーベラ"); equal(flowerByKey("nothing"), null); });
test("findFlower：ない花は最初の花（画面に何か出すため）", () => { equal(findFlower("sweetpea").key, "sweetpea"); equal(findFlower("nothing").key, FLOWERS[0].key); });
test("stageImage：イラストとシルエットの場所", () => {
  equal(stageImage("gerbera", 0, false), "assets/flowers/gerbera/1_seed.webp");
  equal(stageImage("gerbera", 5, true), "assets/flowers/gerbera/silhouette/6_flower.webp");
});
