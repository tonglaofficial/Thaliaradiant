"use strict";

const fs = require("fs");
const path = require("path");

const SALES_KEY = "thalia-sales-v1";
const SKIP_DIRS = new Set([".git", "node_modules"]);

function readSalesSnapshot(root) {
  const source = findSnapshot(root);
  if (!source) {
    return { key: SALES_KEY, readable: false, bills: null, source: null, reason: "no-file" };
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(source, "utf8"));
  } catch {
    return { key: SALES_KEY, readable: false, bills: null, source, reason: "invalid" };
  }

  const bills = Array.isArray(parsed) ? parsed : parsed && parsed.bills;
  if (!Array.isArray(bills)) {
    return { key: SALES_KEY, readable: false, bills: null, source, reason: "no-bills" };
  }

  return { key: SALES_KEY, readable: true, bills, source, reason: null };
}

function findSnapshot(root) {
  const hits = [];
  walk(root, hits);
  hits.sort();
  return hits[0] || null;
}

function walk(dir, hits) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, hits);
    } else if (entry.isFile() && isSnapshotName(entry.name)) {
      hits.push(full);
    }
  }
}

function isSnapshotName(name) {
  return name.replace(/\.(json|ndjson)$/i, "") === SALES_KEY;
}

module.exports = {
  SALES_KEY,
  readSalesSnapshot,
};
