// Service Worker：電波がなくてもアプリを開けるようにする仕組み。
// ブラウザがページとは別に動かし、ページがファイルを取りに行くたびに間に入る。
//
// やり方（2026-12-16 から）：「取っておいた写し（キャッシュ）があれば、ネットを待たずに写しを出す」
// なぜ：電車や地下など電波が弱い場所では、ネットの返事を待つと起動に10秒ほどかかっていた（写しなら0.2秒ほど）。
//
// 新しい版の届き方：
//   1. 直した版を公開すると、この sw.js の CACHE の名前が変わっている
//   2. アプリを開くと、ブラウザが sw.js の変化に気づき、裏で新しい版のファイルを全部取りに行く
//      （1つでも取れなければ、新しい版は入れず、今の版のまま。ファイルの版がまざって動かなくなるのを防ぐため）
//   3. 次にアプリを開いたときから新しい版になる（＝ 確かめるときは「閉じて開き直す」を2回）
// そのため、どのファイルを変えたときも CACHE の名前を変えること（変えないと、写しの古いファイルが出続ける）。
//
// 開発中の PC（localhost）だけは今までどおり「まずネット → だめなら写し」。直したファイルがすぐ反映されるように。

// どのファイルを変えたときも、この名前を変える（新しい版を取りに行き、古い写しを片づける合図になる）
const CACHE = "tanemaki-v0.14-random-growth";

const FLOWERS = ["alstroemeria", "gerbera", "sweetpea", "sunflower", "lisianthus"];
const STAGES = ["1_seed", "2_sprout", "3_leaf", "4_bud", "5_swollen_bud", "6_flower"];
const UI = ["brick_frame", "calm_frame", "calm_frame_dark", "calm_frame_light", "logo", "row_frame", "soft_rect", "tile_frame", "tile_frame_light", "wash_circle", "wash_pill", "wash_ring", "wood_chips"];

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
  "js/garden.js",
  "js/garden-view.js",
  "js/reminder.js",
  "js/icons.js",
  "js/splash.js",
  "js/stamp.js",
  "js/steps.js",
  "js/phrase.js",
  "js/store.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  ...FLOWERS.map((f) => `assets/flowers/${f}/seed_pick.webp`),
  ...UI.map((name) => `assets/ui/${name}.webp`),
  ...FLOWERS.flatMap((f) => STAGES.flatMap((s) => [`assets/flowers/${f}/${s}.webp`, `assets/flowers/${f}/silhouette/${s}.webp`, `assets/flowers/${f}/stamp/${s}.webp`])),
  ...FLOWERS.flatMap((f) => [`assets/flowers/${f}/garden/leaf.webp`, `assets/flowers/${f}/garden/flower.webp`]), // 花壇（葉と花の2枚）
];

// 入れたとき：一覧のファイルを全部取っておく。
// cache: "reload" … ブラウザ自身の一時保存（HTTP キャッシュ）は使わず、必ずサーバーから新しいものを取る
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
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

// 開発中の PC かどうか（python -m http.server で開いたとき）
const DEV = ["localhost", "127.0.0.1"].includes(self.location.hostname);

// ファイルを取りに行くたび
self.addEventListener("fetch", (event) => {
  const request = event.request;
  // 自分のサイトの GET だけ扱う（ほかのサイトには何も送らないし、間にも入らない）
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(DEV ? networkFirst(request) : cacheFirst(request));
});

/** ふだん：写しがあれば写し。なければネット（テストのページなど、一覧にないファイル） */
async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: CACHE, ignoreSearch: true });
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch {
    // 画面の切り替え（ページそのもの）を求められたら、index.html を返す
    if (request.mode === "navigate") return caches.match("index.html", { cacheName: CACHE });
    return Response.error();
  }
}

/** 開発中の PC：ネット → だめなら写し（ネットから取れたものは写しも新しくする） */
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") return caches.match("index.html");
    return Response.error();
  }
}
