// Service Worker：電波がなくてもアプリを開けるようにする仕組み。
// ブラウザがページとは別に動かし、ページがファイルを取りに行くたびに間に入る。
//
// やり方：「まずネットから取る → 取れなければ、前に取っておいた写し（キャッシュ）を使う」
// なぜ：開発中に直したファイルがすぐ反映されるようにするため（古い写しが出続ける、というつまずきを防ぐ）。
// 電波がないときだけ写しを使うので、オフラインでも開ける。

// ファイルの一覧を変えたら、この番号を上げる（古い写しを片づける合図になる）
const CACHE = "tanemaki-v0.4-stepcount";

const FLOWERS = ["alstroemeria", "gerbera", "sweetpea", "sunflower"];
const STAGES = ["1_seed", "2_sprout", "3_leaf", "4_bud", "5_swollen_bud", "6_flower"];
const UI = ["calm_frame", "calm_frame_dark", "calm_frame_light", "row_frame", "soft_rect", "tile_frame", "tile_frame_light", "wash_circle", "wash_pill", "wash_ring"];

// 最初に取っておくファイル
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "fonts/ZenMaruGothic-Regular.woff2",
  "fonts/ZenMaruGothic-Bold.woff2",
  "js/app.js",
  "js/backup.js",
  "js/calendar.js",
  "js/date.js",
  "js/db.js",
  "js/dom.js",
  "js/flowers.js",
  "js/growth.js",
  "js/grow-show.js",
  "js/preload.js",
  "js/zukan.js",
  "js/zukan-view.js",
  "js/reminder.js",
  "js/icons.js",
  "js/stamp.js",
  "js/steps.js",
  "js/store.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  ...FLOWERS.map((f) => `assets/flowers/${f}/seed_pick.webp`),
  ...UI.map((name) => `assets/ui/${name}.webp`),
  ...FLOWERS.flatMap((f) => STAGES.flatMap((s) => [`assets/flowers/${f}/${s}.webp`, `assets/flowers/${f}/silhouette/${s}.webp`, `assets/flowers/${f}/stamp/${s}.webp`])),
];

// 入れたとき：一覧のファイルを全部取っておく
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

// 新しい版になったとき：古い番号の写しを消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// ファイルを取りに行くたび：ネット → だめなら写し
self.addEventListener("fetch", (event) => {
  const request = event.request;
  // 自分のサイトの GET だけ扱う（ほかのサイトには何も送らないし、間にも入らない）
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // 画面の切り替え（ページそのもの）を求められたら、index.html を返す
        if (request.mode === "navigate") return caches.match("index.html");
        return Response.error();
      }),
  );
});
