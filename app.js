"use strict";

const ledger = globalThis.ThaliaLedger;
const STORAGE_KEY = "thalia.sales.bills.v1";

const today = new Date();
const todayIso = ledger.isoDate(today);
const yearMonth = ledger.yearMonthFromDate(today);
const bounds = ledger.monthBounds(yearMonth);

let bills = loadBills();
let selected = null;

const form = document.getElementById("bill-form");
const formError = document.getElementById("form-error");
const formStatus = document.getElementById("form-status");
const storageWarning = document.getElementById("storage-warning");
const dateInput = form.elements.date;

dateInput.min = bounds.min;
dateInput.max = bounds.max;
dateInput.value = todayIso;
document.getElementById("today-line").textContent = ledger.formatTodayLine(today);

form.addEventListener("submit", onCreate);
document.getElementById("page-today").addEventListener("click", onClick);
document.getElementById("page-today").addEventListener("submit", onSetPrice);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selected) {
    selected = null;
    render();
  }
});

render();

function onCreate(event) {
  event.preventDefault();
  const data = new FormData(form);
  const type = String(data.get("type") || "");
  const color = String(data.get("color") || "");
  const qty = ledger.parseQtyInput(data.get("qty"));
  const price = ledger.parsePriceInput(data.get("price"));
  const date = String(data.get("date") || "");

  if (!ledger.TYPES.includes(type) || !ledger.COLORS.includes(color)) {
    showError("เลือกประเภทชิ้นงานและสีตัวบ้าน");
    return;
  }
  if (qty == null) {
    showError("จำนวนต้องเป็นเลขเต็มตั้งแต่ 1 ถึง " + ledger.MAX_QTY);
    return;
  }
  if (!price.ok) {
    showError("ราคาต้องเป็นจำนวนเงินไม่ติดลบ หรือเว้นว่างถ้ายังรอราคา");
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < bounds.min || date > bounds.max) {
    showError("วันที่ต้องอยู่ในเดือนนี้");
    return;
  }

  const bill = { id: createId(), date, type, color, qty, price: price.price };
  if (!ledger.pieceFromBill(bill)) {
    showError("บันทึกบิลนี้ไม่ได้");
    return;
  }

  bills.unshift(bill);
  persist();
  form.elements.qty.value = "1";
  form.elements.price.value = "";
  hideError();
  const value = price.price == null ? "รอราคา" : ledger.formatBaht(ledger.roundMoney(price.price * qty));
  formStatus.textContent = "บันทึก" + type + " สี" + color + " " + qty + " ชิ้น · " + value;
  render();
}

function onClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "delete") {
    const bill = findBill(button.dataset.id);
    if (!bill) return;
    const label = bill.type + " สี" + bill.color + " " + bill.qty + " ชิ้น";
    if (!window.confirm("ลบ" + label + " จากสมุดขาย?")) return;
    bills = bills.filter((item) => item.id !== bill.id);
    persist();
    render();
    return;
  }
  if (action === "clear-price") {
    replaceBill(button.dataset.id, (bill) => ({ ...bill, price: null }));
    return;
  }
  if (action === "open-cell") {
    const next = { type: button.dataset.type, color: button.dataset.color };
    if (selected && selected.type === next.type && selected.color === next.color) selected = null;
    else selected = next;
    render();
    if (selected) document.getElementById("cell-detail").scrollIntoView({ block: "nearest" });
  }
}

function onSetPrice(event) {
  const priceForm = event.target.closest("form[data-action='set-price']");
  if (!priceForm) return;
  event.preventDefault();
  const parsed = ledger.parsePriceInput(new FormData(priceForm).get("price"));
  const error = priceForm.querySelector(".form-error");
  if (!parsed.ok || parsed.price == null) {
    if (error) {
      error.hidden = false;
      error.textContent = "ใส่ราคาต่อชิ้นเป็นจำนวนเงิน";
    }
    return;
  }
  replaceBill(priceForm.dataset.id, (bill) => ({ ...bill, price: parsed.price }));
}

function render() {
  const summary = ledger.summarizeMonth(bills, yearMonth);
  document.getElementById("month-name").textContent =
    ledger.thaiMonthTitle(yearMonth) + " · แยกตามประเภทชิ้นงานและสีตัวบ้าน";
  document.getElementById("month-totals").textContent = ledger.summaryLine(summary.grand);
  renderToday();
  renderMatrix(summary);
  renderDetail();
}

function renderToday() {
  const host = document.getElementById("today-list");
  const rows = ledger.billsOnDate(bills, todayIso);
  host.replaceChildren();
  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-copy";
    empty.textContent = "วันนี้ยังไม่มีบิล งานที่ลูกค้าสั่งทางไลน์ บันทึกได้จากแบบฟอร์มด้านบน";
    host.append(empty);
    return;
  }
  const list = document.createElement("div");
  for (const bill of rows) list.append(renderBill(bill, false));
  host.append(list);
}

function renderMatrix(summary) {
  const body = document.getElementById("month-matrix-body");
  body.replaceChildren();
  for (const type of ledger.TYPES) {
    body.append(renderRow(type, summary.cells[type], summary.rowTotals[type], false));
  }
  body.append(renderRow("รวม", summary.colTotals, summary.grand, true));
}

function renderRow(label, byColor, total, isTotal) {
  const row = document.createElement("tr");
  if (isTotal) row.className = "totals";
  const head = document.createElement("th");
  head.scope = "row";
  head.textContent = label;
  row.append(head);

  for (const color of ledger.COLORS) {
    const cell = byColor[color];
    row.append(isTotal ? staticCell(cell) : dataCell(label, color, cell));
  }
  row.append(staticCell(total));
  return row;
}

function dataCell(type, color, cell) {
  const td = document.createElement("td");
  td.dataset.type = type;
  td.dataset.color = color;
  const view = ledger.presentCell(cell);
  if (view.empty) {
    td.setAttribute("aria-label", type + " สี" + color + " ยังไม่มียอด");
    fillCell(td, cell);
    return td;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cell-btn";
  button.dataset.action = "open-cell";
  button.dataset.type = type;
  button.dataset.color = color;
  button.setAttribute("aria-pressed", selected && selected.type === type && selected.color === color ? "true" : "false");
  if (button.getAttribute("aria-pressed") === "true") button.classList.add("is-selected");
  button.setAttribute("aria-label", cellLabel(type, color, view));
  fillCell(button, cell);
  td.append(button);
  return td;
}

function staticCell(cell) {
  const td = document.createElement("td");
  fillCell(td, cell);
  return td;
}

function fillCell(el, cell) {
  const view = ledger.presentCell(cell);
  if (view.empty) {
    const dash = document.createElement("span");
    dash.className = "empty";
    dash.textContent = "—";
    el.append(dash);
    return;
  }
  const stack = document.createElement("div");
  stack.className = "cell-stack";
  const qty = document.createElement("span");
  qty.className = "qty";
  qty.textContent = view.qtyText;
  stack.append(qty);
  if (view.amountText) {
    const money = document.createElement("span");
    money.className = "money";
    money.textContent = view.amountText;
    stack.append(money);
  }
  if (view.pendingText) {
    const pending = document.createElement("span");
    pending.className = "pending-pill";
    pending.textContent = view.pendingText;
    stack.append(pending);
  }
  el.append(stack);
}

function renderDetail() {
  const host = document.getElementById("cell-detail");
  if (!selected) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  const rows = ledger.billsInCell(bills, yearMonth, selected.type, selected.color);
  if (rows.length === 0) {
    selected = null;
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  host.hidden = false;
  host.replaceChildren();
  const title = document.createElement("h3");
  title.textContent = selected.type + " · สี" + selected.color;
  host.append(title);
  for (const bill of rows) host.append(renderBill(bill, true));
}

function renderBill(bill, withDate) {
  const article = document.createElement("article");
  article.className = "bill";
  article.dataset.id = bill.id;

  const text = document.createElement("div");
  const title = document.createElement("p");
  title.className = "bill-title";
  title.textContent = bill.type + " · สี" + bill.color;
  const meta = document.createElement("p");
  meta.className = "bill-meta";
  const when = withDate ? ledger.formatThaiDate(bill.date) + " · " : "";
  meta.textContent = when + bill.qty + " ชิ้น";
  text.append(title, meta);

  const money = document.createElement("p");
  money.className = "bill-money";
  if (bill.price == null) {
    const pill = document.createElement("span");
    pill.className = "pending-pill";
    pill.textContent = "รอราคา";
    money.append(pill);
  } else {
    money.textContent = priceLine(bill);
  }
  text.append(money);
  article.append(text);
  article.append(actions(bill));
  return article;
}

function actions(bill) {
  const wrap = document.createElement("div");
  wrap.className = "bill-actions";
  if (bill.price == null) {
    const priceForm = document.createElement("form");
    priceForm.className = "set-price";
    priceForm.dataset.action = "set-price";
    priceForm.dataset.id = bill.id;
    const input = document.createElement("input");
    input.name = "price";
    input.type = "text";
    input.inputMode = "decimal";
    input.placeholder = "ราคาต่อชิ้น";
    input.setAttribute("aria-label", "ราคาต่อชิ้นของ" + bill.type + " สี" + bill.color);
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "ghost";
    save.textContent = "บันทึกราคา";
    const error = document.createElement("p");
    error.className = "form-error";
    error.hidden = true;
    priceForm.append(input, save, error);
    wrap.append(priceForm);
  } else {
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "ghost";
    clear.dataset.action = "clear-price";
    clear.dataset.id = bill.id;
    clear.textContent = "ล้างราคา";
    wrap.append(clear);
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "ghost danger";
  remove.dataset.action = "delete";
  remove.dataset.id = bill.id;
  remove.textContent = "ลบ";
  wrap.append(remove);
  return wrap;
}

function priceLine(bill) {
  const total = ledger.formatBaht(ledger.roundMoney(bill.price * bill.qty));
  if (bill.qty === 1) return total;
  return ledger.formatBaht(bill.price) + " ต่อชิ้น · รวม " + total;
}

function cellLabel(type, color, view) {
  return [type, "สี" + color, view.qtyText, view.amountText, view.pendingText].filter(Boolean).join(" ");
}

function replaceBill(id, mutate) {
  const bill = findBill(id);
  if (!bill) return;
  const next = mutate(bill);
  if (!ledger.pieceFromBill(next)) return;
  bills = bills.map((item) => (item.id === id ? next : item));
  persist();
  render();
}

function findBill(id) {
  return bills.find((bill) => bill.id === id) || null;
}

function showError(message) {
  formError.hidden = false;
  formError.textContent = message;
  formStatus.textContent = "";
}

function hideError() {
  formError.hidden = true;
  formError.textContent = "";
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bills));
    storageWarning.hidden = true;
  } catch {
    storageWarning.hidden = false;
  }
}

function loadBills() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    let changed = false;
    const cleaned = [];
    for (const item of parsed) {
      if (!ledger.pieceFromBill(item)) continue;
      if (typeof item.id !== "string" || item.id === "") {
        cleaned.push({ ...item, id: createId() });
        changed = true;
      } else {
        cleaned.push(item);
      }
    }
    if (changed) localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    return cleaned;
  } catch {
    return [];
  }
}

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return "b-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
