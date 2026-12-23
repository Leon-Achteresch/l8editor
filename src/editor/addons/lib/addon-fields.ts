import type { AddonField, AddonFormatRules, AddonLimits, AddonRow, AddonValues } from "../types/addon-catalog";

const FORMAT = "format";
const IN_VIDEO = "fit";

export function isFieldShown(field: AddonField, values: AddonValues) {
  if (field.newOnly && values.format === IN_VIDEO) return false;
  if (field.of && typeof values[field.of] !== "number") return false;
  return Object.entries(field.when ?? {}).every(([id, allowed]) => allowed.includes(values[id]));
}

export function formatFields(fields: AddonField[], { placed, fits }: AddonFormatRules) {
  if (placed) return fields.filter((field) => field.id !== FORMAT);
  if (fits) return fields;
  return fields.map((field) => field.id === FORMAT ? { ...field, choices: field.choices.filter(([id]) => id !== IN_VIDEO) } : field);
}

function isRowFilled(field: AddonField, row: unknown) {
  if (typeof row !== "object" || row === null) return false;
  const cells: AddonRow = { ...row };
  return field.columns.every((column) => !column.required || String(cells[column.id] ?? "").trim() !== "");
}

function isFilled(field: AddonField, value: unknown) {
  if (field.kind === "media") return typeof value === "number";
  if (field.kind === "mediaList") return Array.isArray(value) && value.length >= (field.minItems ?? 1);
  if (field.kind === "list") return Array.isArray(value) && value.filter((row) => isRowFilled(field, row)).length >= (field.minItems ?? 1);
  return typeof value !== "string" || value.trim() !== "";
}

export function missingFields(fields: AddonField[], values: AddonValues) {
  return fields.filter((field) => field.required && !isFilled(field, values[field.id])).map((field) => field.label);
}

export function emptyRow(field: AddonField): AddonRow {
  return Object.fromEntries(field.columns.map((column) => [column.id, column.default]));
}

export function nextRow(field: AddonField, rows: AddonRow[]): AddonRow {
  const row = emptyRow(field);
  const last = rows.at(-1);
  if (field.source !== "subtitles" || !last) return row;
  const start = Number(last.end) || 0;
  return { ...row, start, end: Math.round((start + 2) * 10) / 10 };
}

export function isWithin(field: AddonLimits, value: number) {
  return Number.isFinite(value) && clampNumber(field, value) === value;
}

export function clampNumber(field: AddonLimits, value: number) {
  return Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, value));
}

export function formatNumber(value: number, unit?: string) {
  const text = value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
  return unit ? `${text} ${unit}` : text;
}
