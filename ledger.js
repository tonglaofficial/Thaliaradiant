"use strict";

const TYPES = ["บ้านแขวนกุญแจ", "กล่องใส่รูป", "พวงกุญแจบ้านจิ๋ว"];
const COLORS = ["ชมพู", "ฟ้า", "แดง", "ครีม"];
const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];
const THAI_WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const MAX_QTY = 999;

function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

function blankCell() {
  return { count: 0, amount: 0, pending: 0 };
}

function addInto(target, piece) {
  target.count += piece.count;
  target.amount = roundMoney(target.amount + piece.amount);
  target.pending += piece.pending;
}

function pieceFromBill(bill) {
  if (!bill || typeof bill !== "object") return null;
  if (!TYPES.includes(bill.type) || !COLORS.includes(bill.color)) return null;
  if (typeof bill.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(bill.date)) return null;
  if (!Number.isInteger(bill.qty) || bill.qty < 1 || bill.qty > MAX_QTY) return null;

  const price = bill.price;
  if (price == null) {
    return { type: bill.type, color: bill.color, date: bill.date, count: bill.qty, amount: 0, pending: bill.qty };
  }
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) return null;
  return {
    type: bill.type,
    color: bill.color,
    date: bill.date,
    count: bill.qty,
    amount: roundMoney(price * bill.qty),
    pending: 0,
  };
}

function summarizeMonth(bills, yearMonth) {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    throw new Error("yearMonth must be YYYY-MM");
  }

  const cells = {};
  const rowTotals = {};
  for (const type of TYPES) {
    cells[type] = {};
    rowTotals[type] = blankCell();
    for (const color of COLORS) cells[type][color] = blankCell();
  }
  const colTotals = {};
  for (const color of COLORS) colTotals[color] = blankCell();
  const grand = blankCell();

  const list = Array.isArray(bills) ? bills : [];
  for (const bill of list) {
    const piece = pieceFromBill(bill);
    if (!piece || !piece.date.startsWith(yearMonth + "-")) continue;
    addInto(cells[piece.type][piece.color], piece);
    addInto(rowTotals[piece.type], piece);
    addInto(colTotals[piece.color], piece);
    addInto(grand, piece);
  }

  return { yearMonth, cells, rowTotals, colTotals, grand };
}

function formatBaht(amount) {
  const formatted = new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return "฿" + formatted;
}

function presentCell(cell) {
  if (!cell || cell.count === 0) {
    return { empty: true, qtyText: "", amountText: "", pendingText: "" };
  }
  const fullyPending = cell.pending >= cell.count;
  const partiallyPending = cell.pending > 0 && !fullyPending;
  let pendingText = "";
  if (fullyPending) pendingText = "รอราคา";
  else if (partiallyPending) pendingText = "รอราคา " + cell.pending + " ชิ้น";
  return {
    empty: false,
    qtyText: cell.count + " ชิ้น",
    amountText: fullyPending ? "" : formatBaht(cell.amount),
    pendingText,
  };
}

function summaryLine(cell) {
  const view = presentCell(cell);
  if (view.empty) return "เดือนนี้ยังไม่มียอด";
  return [view.qtyText, view.amountText, view.pendingText].filter(Boolean).join(" · ");
}

function thaiMonthTitle(yearMonth) {
  const [year, month] = yearMonth.split("-").map(Number);
  return THAI_MONTHS[month - 1] + " " + (year + 543);
}

function formatThaiDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return day + " " + THAI_MONTHS[month - 1] + " " + (year + 543);
}

function isoDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

function yearMonthFromDate(date) {
  return isoDate(date).slice(0, 7);
}

function formatTodayLine(date) {
  return "หน้าวันนี้ · วัน" + THAI_WEEKDAYS[date.getDay()] + "ที่ " + formatThaiDate(isoDate(date));
}

function monthBounds(yearMonth) {
  const [year, month] = yearMonth.split("-").map(Number);
  const last = new Date(year, month, 0).getDate();
  return {
    min: yearMonth + "-01",
    max: yearMonth + "-" + String(last).padStart(2, "0"),
  };
}

function parseQtyInput(value) {
  const trimmed = String(value == null ? "" : value).trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const qty = Number(trimmed);
  if (qty < 1 || qty > MAX_QTY) return null;
  return qty;
}

function parsePriceInput(value) {
  const trimmed = String(value == null ? "" : value).trim().replace(/,/g, "");
  if (trimmed === "") return { ok: true, price: null };
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return { ok: false, price: null };
  return { ok: true, price: roundMoney(Number(trimmed)) };
}

function billsOnDate(bills, iso) {
  const list = Array.isArray(bills) ? bills : [];
  return list.filter((bill) => pieceFromBill(bill) && bill.date === iso);
}

function billsInCell(bills, yearMonth, type, color) {
  const list = Array.isArray(bills) ? bills : [];
  return list.filter((bill) => {
    const piece = pieceFromBill(bill);
    return piece && piece.date.startsWith(yearMonth + "-") && bill.type === type && bill.color === color;
  });
}

const api = {
  TYPES,
  COLORS,
  MAX_QTY,
  roundMoney,
  pieceFromBill,
  summarizeMonth,
  formatBaht,
  presentCell,
  summaryLine,
  thaiMonthTitle,
  formatThaiDate,
  isoDate,
  yearMonthFromDate,
  formatTodayLine,
  monthBounds,
  parseQtyInput,
  parsePriceInput,
  billsOnDate,
  billsInCell,
};

if (typeof module === "object" && module.exports) {
  module.exports = api;
} else {
  globalThis.ThaliaLedger = api;
}
