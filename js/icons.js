// 目標のアイコン（線の仮アイコン。v0.3 ごろ手描きに差し替える予定）。
// 形は mockups/GoalNew.dc.html の6つと同じ。key は保存や書き出しに使う名前なので、あとから変えないこと。
export const ICONS = [
  { key: "hand", name: "手", d: "M8 11V5a1.5 1.5 0 0 1 3 0v5M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a5 5 0 0 1-4.3-2.5L4 14.5a1.5 1.5 0 0 1 2.5-1.6L8 15" },
  { key: "note", name: "音符", d: "M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" },
  { key: "moon", name: "月", d: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" },
  { key: "book", name: "本", d: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" },
  { key: "shoe", name: "くつ", d: "M3 16h18v3H3zM3 16V8h5l2 4 6 1a5 5 0 0 1 5 3" },
  { key: "cup", name: "コップ", d: "M6 4h12l-1.5 16h-9zM6.6 9h10.8" },
];

export function findIcon(key) {
  return ICONS.find((ic) => ic.key === key) ?? ICONS[0];
}
