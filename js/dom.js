// 画面の部品をつくる小さな道具。
// 文字は必ず textContent で入れる（innerHTML は使わない）。
// なぜ：利用者が入力した目標名に <script> などが書かれていても、ただの文字として表示され、プログラムとして動かないため（XSS 対策）。

/**
 * 要素をつくる。例：el("p", { class: "name" }, "爪をかまない")
 * @param {string} tag タグ名
 * @param {object} attrs 属性。on〇〇 は出来事（クリックなど）の受け取り
 * @param {...(Node|string|null)} children 中身。文字は textContent と同じ扱い
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  setAttrs(node, attrs);
  append(node, children);
  return node;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** 線のアイコン（SVG）。d はアイコンの形 */
export function icon(d, label) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  for (const part of [].concat(d)) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", part);
    svg.appendChild(path);
  }
  return svg;
}

function setAttrs(node, attrs) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "class") {
      node.className = value;
    } else {
      node.setAttribute(key, value === true ? "" : String(value));
    }
  }
}

function append(node, children) {
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
}
