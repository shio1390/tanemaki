// IndexedDB（ブラウザの中のデータベース）とのやりとり。
// データはこの端末の中だけに置き、外部のサーバーには送らない。
//
// 箱（オブジェクトストア）は2つ：
//   goals   … 目標。id で引く
//   records … 記録。id は「目標のid:日付」（例 "abc:2026-12-11"）にして、1つの目標につき1日1件にする
//             goalId で引けるよう索引（インデックス）もつける

const DB_NAME = "tanemaki";
const DB_VERSION = 1; // 箱の形を変えるときは、この番号を上げて onupgradeneeded に手順を足す

let dbPromise = null;

/** データベースを開く（1回だけ開いて使い回す） */
export function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new Error("この端末では IndexedDB が使えません"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    // 初めて開いたとき（または版が上がったとき）に、箱をつくる
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("goals")) {
        db.createObjectStore("goals", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("records")) {
        const records = db.createObjectStore("records", { keyPath: "id" });
        records.createIndex("goalId", "goalId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("ほかのタブでこのアプリが開いているため、データベースを開けません"));
  });
  return dbPromise;
}

/** 1つの箱の中身を全部読む */
export async function getAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** 1件入れる（同じ id があれば上書き） */
export async function put(storeName, value) {
  return write(storeName, (store) => store.put(value));
}

/** 1件消す */
export async function remove(storeName, id) {
  return write(storeName, (store) => store.delete(id));
}

// 書き込みは「全部終わった（complete）」の合図を待ってから成功にする
async function write(storeName, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("保存が取り消されました"));
  });
}

/**
 * 「このサイトのデータを消さないで」とブラウザにお願いする。
 * Chrome / Edge では効くことがある。iPhone の Safari は、ホーム画面に追加して使うことが一番の対策。
 */
export async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // お願いできなくても、アプリはそのまま使える
  }
}

/**
 * 目標を1つ、その記録といっしょに消す。
 * 1つの取引でまとめて行うので、「目標は消えたのに記録だけ残る」ということが起きない。
 */
export async function removeGoalWithRecords(goalId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["goals", "records"], "readwrite");
    tx.objectStore("goals").delete(goalId);
    // 索引 goalId で、この目標の記録だけを順に消す
    const cursorReq = tx.objectStore("records").index("goalId").openCursor(IDBKeyRange.only(goalId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("消すのが取り消されました"));
  });
}

/**
 * 目標と記録を、まるごと入れ替える（読み込みで使う）。
 * 1つの取引（トランザクション）でまとめて行うので、途中で失敗したら全部取り消され、
 * 「古いデータは消えたのに新しいデータが半分しか入っていない」ということが起きない。
 */
export async function replaceAll(goals, records) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["goals", "records"], "readwrite");
    const g = tx.objectStore("goals");
    const r = tx.objectStore("records");
    g.clear();
    r.clear();
    goals.forEach((x) => g.put(x));
    records.forEach((x) => r.put(x));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("読み込みが取り消されました"));
  });
}
