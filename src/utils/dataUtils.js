/**
 * dataUtils.js
 * Pure utility functions — no React, no side-effects.
 */

import * as XLSX from "xlsx";

export function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeName(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  while (s.endsWith("*") || s.endsWith("+")) s = s.slice(0, -1).trim();
  return s || null;
}

export function normalizePredictionStudentId(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  const dotIdx = s.indexOf(".");
  if (dotIdx >= 0 && dotIdx < s.length - 1) s = s.slice(dotIdx + 1).trim();
  while (s.endsWith("*") || s.endsWith("+")) s = s.slice(0, -1).trim();
  return s || null;
}

export function parseExcelDate(value) {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date && !isNaN(value)) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    if (XLSX) {
      const parsed = XLSX.SSF.parse_date_code(value);
      if (parsed)
        return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }
  const d = new Date(value);
  if (!isNaN(d)) return d.toISOString().slice(0, 10);
  return null;
}

export function mean(arr) {
  const vals = arr.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function hasCols(rows, cols) {
  if (!rows.length) return false;
  const keys = new Set(Object.keys(rows[0]));
  return cols.every((c) => keys.has(c));
}
