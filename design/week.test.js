"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { readSalesSnapshot } = require("./read-sales");

const root = path.join(__dirname, "..");
const notePath = path.join(__dirname, "2026-11-30.json");
const note = JSON.parse(fs.readFileSync(notePath, "utf8"));
const copiedPhrases = ["อะคริลิกใสปิ๊ง", "งานเกรดพรีเมี่ยม", "ลอกฟิล์มกันรอยก่อนใช้งาน", "ส่งตรงถึงมือคุณ"];

const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "thalia-sales-"));
const missing = readSalesSnapshot(emptyDir);
assert.strictEqual(missing.readable, false);
assert.strictEqual(missing.reason, "no-file");
assert.strictEqual(missing.bills, null);

const snapshotPath = path.join(emptyDir, "thalia-sales-v1.json");
fs.writeFileSync(snapshotPath, JSON.stringify([{ id: "b1", qty: 1 }]));
const found = readSalesSnapshot(emptyDir);
assert.strictEqual(found.readable, true);
assert.strictEqual(found.bills.length, 1);
assert.strictEqual(found.source, snapshotPath);

fs.writeFileSync(snapshotPath, "{");
const invalid = readSalesSnapshot(emptyDir);
assert.strictEqual(invalid.readable, false);
assert.strictEqual(invalid.reason, "invalid");

const decoy = path.join(emptyDir, "2026-11-30.json");
fs.writeFileSync(decoy, JSON.stringify({ sales: { key: "thalia-sales-v1" } }));
fs.unlinkSync(snapshotPath);
const ignored = readSalesSnapshot(emptyDir);
assert.strictEqual(ignored.readable, false);

const repoSales = readSalesSnapshot(root);
assert.strictEqual(repoSales.readable, false);
assert.strictEqual(repoSales.reason, "no-file");

assert.strictEqual(note.week, "2026-11-30");
assert.strictEqual(note.issue, "TON-13");
assert.strictEqual(note.channel, "linear");
assert.strictEqual(note.lineMessageSent, false);
assert.strictEqual(note.catalogChanged, false);
assert.strictEqual(note.newPrice, null);
assert.strictEqual(note.bestsellersRanked, false);
assert.deepStrictEqual(note.untouched, ["thalia.html", "index.html", "marketing/ig-catalog.json"]);
for (const file of note.untouched) {
  assert.strictEqual(fs.existsSync(path.join(root, file)), false, file);
}

assert.strictEqual(note.sales.readableFromFile, false);
assert.strictEqual(note.sales.readableFromFile, repoSales.readable);
assert.strictEqual(note.nextIssue.opened, false);
assert.strictEqual(note.nextIssue.title, "แบบสินค้าประจำสัปดาห์ 2026-12-07");

assert.strictEqual(note.choices.length, 3);
const [christmas, polaroid, bestseller] = note.choices;
assert.strictEqual(christmas.applied, false);
assert.deepStrictEqual(christmas.customerVisibleParts, ["หลังคาหิมะ", "ต้นคริสต์มาส", "ของขวัญ"]);
assert.strictEqual(christmas.plainHouseCaptionFound, false);
assert.strictEqual(christmas.sources.length, 2);

assert.strictEqual(polaroid.applied, false);
assert.deepStrictEqual(polaroid.customerVisibleParts, ["กรอบพิมพ์", "แผ่นกันรอย", "จุดแตะสแกน"]);
assert.strictEqual(polaroid.shopCaption.existingPriceBaht.min, 100);
assert.strictEqual(polaroid.shopCaption.existingPriceBaht.max, 149);
assert.strictEqual(polaroid.marketRead.readOn, "2026-11-30");
assert.ok(polaroid.marketRead.observations.every((item) => item.priceBaht < 100));
assert.ok(polaroid.marketRead.observations.every((item) => item.piece !== "กรอบพิมพ์"));

assert.strictEqual(bestseller.applied, false);
assert.deepStrictEqual(bestseller.rankedProducts, []);

const raw = fs.readFileSync(notePath, "utf8");
for (const phrase of copiedPhrases) {
  assert.strictEqual(raw.includes(phrase), false, phrase);
}

console.log("design week 2026-11-30 ok");
