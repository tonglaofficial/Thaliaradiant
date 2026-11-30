"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const ledger = require("./ledger.js");

const { TYPES, COLORS, summarizeMonth, presentCell, summaryLine, formatBaht, parsePriceInput, parseQtyInput } = ledger;

function bill(overrides) {
  return {
    date: "2026-11-30",
    type: "กล่องใส่รูป",
    color: "ชมพู",
    qty: 1,
    price: 450,
    ...overrides,
  };
}

const summary = summarizeMonth(
  [
    bill({ qty: 2, price: 450 }),
    bill({ qty: 1, price: null }),
    bill({ type: "พวงกุญแจบ้านจิ๋ว", color: "ฟ้า", qty: 1, price: null }),
    bill({ type: "บ้านแขวนกุญแจ", color: "แดง", qty: 1, price: 0 }),
    bill({ type: "บ้านแขวนกุญแจ", color: "ครีม", qty: 3, price: 10.01 }),
    bill({ date: "2026-10-31", qty: 5, price: 9999 }),
    bill({ date: "2026-12-01", qty: 4, price: 888 }),
    bill({ color: "ทอง", qty: 1, price: 100 }),
    { date: "2026-11-02", type: "กล่องใส่รูป", color: "ชมพู", qty: "2", price: 100 },
  ],
  "2026-11",
);

const pinkBox = summary.cells["กล่องใส่รูป"]["ชมพู"];
assert.deepEqual(pinkBox, { count: 3, amount: 900, pending: 1 });
assert.equal(presentCell(pinkBox).empty, false);
assert.equal(presentCell(pinkBox).qtyText, "3 ชิ้น");
assert.equal(presentCell(pinkBox).amountText, formatBaht(900));
assert.equal(presentCell(pinkBox).pendingText, "รอราคา 1 ชิ้น");

const blueCharm = summary.cells["พวงกุญแจบ้านจิ๋ว"]["ฟ้า"];
assert.deepEqual(blueCharm, { count: 1, amount: 0, pending: 1 });
assert.equal(presentCell(blueCharm).qtyText, "1 ชิ้น");
assert.equal(presentCell(blueCharm).amountText, "");
assert.equal(presentCell(blueCharm).pendingText, "รอราคา");

const redHouse = summary.cells["บ้านแขวนกุญแจ"]["แดง"];
assert.deepEqual(redHouse, { count: 1, amount: 0, pending: 0 });
assert.equal(presentCell(redHouse).amountText, formatBaht(0));
assert.equal(presentCell(redHouse).pendingText, "");

const creamHouse = summary.cells["บ้านแขวนกุญแจ"]["ครีม"];
assert.equal(creamHouse.count, 3);
assert.equal(creamHouse.amount, 30.03);
assert.equal(creamHouse.pending, 0);

assert.equal(summary.cells["กล่องใส่รูป"]["ฟ้า"].count, 0);
assert.equal(presentCell(summary.cells["กล่องใส่รูป"]["ฟ้า"]).empty, true);

assert.equal(summary.grand.count, 3 + 1 + 1 + 3);
assert.equal(summary.grand.pending, 1 + 1);
assert.equal(summary.grand.amount, 900 + 0 + 30.03);
assert.equal(summary.rowTotals["กล่องใส่รูป"].count, 3);
assert.equal(summary.colTotals["ชมพู"].amount, 900);
assert.equal(summaryLine(summary.grand), "8 ชิ้น · " + formatBaht(930.03) + " · รอราคา 2 ชิ้น");

const onlyPending = summarizeMonth([bill({ price: null, qty: 2 })], "2026-11");
assert.equal(summaryLine(onlyPending.grand), "2 ชิ้น · รอราคา");
assert.equal(summaryLine(summarizeMonth([], "2026-11").grand), "เดือนนี้ยังไม่มียอด");

assert.equal(parseQtyInput("2"), 2);
assert.equal(parseQtyInput("0"), null);
assert.equal(parseQtyInput("1.5"), null);
assert.deepEqual(parsePriceInput(""), { ok: true, price: null });
assert.deepEqual(parsePriceInput("1,200"), { ok: true, price: 1200 });
assert.deepEqual(parsePriceInput("10.5"), { ok: true, price: 10.5 });
assert.equal(parsePriceInput("-1").ok, false);
assert.equal(parsePriceInput("ฟรี").ok, false);

assert.deepEqual(COLORS, ["ชมพู", "ฟ้า", "แดง", "ครีม"]);
assert.deepEqual(TYPES, ["บ้านแขวนกุญแจ", "กล่องใส่รูป", "พวงกุญแจบ้านจิ๋ว"]);
assert.equal(ledger.thaiMonthTitle("2026-11"), "พฤศจิกายน 2569");
assert.equal(ledger.formatTodayLine(new Date(2026, 10, 30)), "หน้าวันนี้ · วันจันทร์ที่ 30 พฤศจิกายน 2569");
assert.equal(ledger.billsInCell([bill({ price: null }), bill({ color: "ฟ้า" })], "2026-11", "กล่องใส่รูป", "ชมพู").length, 1);
assert.deepEqual(ledger.monthBounds("2026-11"), { min: "2026-11-01", max: "2026-11-30" });

const html = fs.readFileSync(require("node:path").join(__dirname, "index.html"), "utf8");
assert.match(html, /id="page-today"/);
assert.match(html, /id="month-summary"/);
const head = html.slice(html.indexOf("<thead>"), html.indexOf("</thead>"));
let cursor = 0;
for (const color of COLORS) {
  const at = head.indexOf(color, cursor);
  assert.ok(at > cursor, "column " + color + " should follow the previous color");
  cursor = at + color.length;
}
for (const type of TYPES) {
  assert.match(html, new RegExp(type));
}

console.log("ledger tests passed");
