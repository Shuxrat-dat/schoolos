/**
 * Загрузка списка учеников из Excel (.xlsx) или CSV.
 *
 * Первая строка — заголовки. Обязательны «Фамилия», «Имя», «Класс»; остальные колонки необязательны.
 * .xlsx читается без сторонних библиотек: файл — это zip-архив, первый лист и общие строки распаковываются
 * встроенным в браузер DecompressionStream.
 */
import type { DB, Guardian, SchoolClass, Student } from "./types";
import { download } from "./utils";
import { today } from "./logic";

export const TEMPLATE_HEADERS = ["Фамилия", "Имя", "Отчество", "Класс", "Дата рождения", "Пол", "Родитель (ФИО)", "Кем приходится", "Телефон родителя", "Стоимость обучения", "ID в терминале", "Номер карты", "Адрес"];

export function downloadTemplate() {
  const rows = [TEMPLATE_HEADERS, ["Иванов", "Алишер", "Рустамович", "5-А", "15.03.2015", "М", "Иванова Дилноза", "Мать", "+998 90 123 45 67", "2500000", "1001", "", "г. Ташкент"]];
  download("шаблон-ученики.csv", rows.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(";")).join("\r\n"), "text/csv");
}

/* ---------- чтение файла в таблицу строк ---------- */
function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ";" : (first.includes("\t") ? "\t" : ",");
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Record<string, string>> {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out: Record<string, string> = {};
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Файл повреждён или это не Excel (.xlsx)");
  let p = v.getUint32(eocd + 16, true);
  const n = v.getUint16(eocd + 10, true);
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = u8.slice(start, start + size);
    if (method === 0) out[name] = dec.decode(data);
    else if (method === 8) out[name] = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  }
  return out;
}

async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const sheetName = Object.keys(files).filter((n) => n.startsWith("xl/worksheets/")).sort((a, b) => parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")))[0];
  if (!sheetName) throw new Error("В файле не найден лист с данными");
  const xml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
  const strings = files["xl/sharedStrings.xml"] ? [...xml(files["xl/sharedStrings.xml"]).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join("")) : [];
  const rows: string[][] = [];
  for (const r of xml(files[sheetName]).getElementsByTagName("row")) {
    const row: string[] = [];
    for (const c of r.getElementsByTagName("c")) {
      const ref = c.getAttribute("r") ?? "";
      const col = [...ref.replace(/\d+/g, "")].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute("t"), val = c.getElementsByTagName("v")[0]?.textContent ?? "";
      const text = t === "s" ? strings[Number(val)] ?? "" : t === "inlineStr" ? [...c.getElementsByTagName("t")].map((x) => x.textContent).join("") : val;
      row[col >= 0 ? col : row.length] = text;
    }
    rows.push(Array.from(row, (x) => x ?? ""));
  }
  return rows;
}

export async function readTable(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) return parseXlsx(await file.arrayBuffer());
  if (/\.xls$/i.test(file.name)) throw new Error("Старый формат .xls не поддерживается: сохраните файл как .xlsx или CSV");
  return parseCsv(await file.text());
}

/* ---------- таблица → ученики ---------- */
const COLS: Record<string, RegExp> = {
  last: /^фамил/i, first: /^имя/i, patr: /^отчеств/i, cls: /^класс/i, birth: /рожд/i, gender: /^пол$/i,
  gName: /^родител|^опекун|фио родит/i, gRel: /кем прих|родство/i, gPhone: /телефон/i, tuition: /стоимост|оплат|сумм/i,
  hik: /терминал|employee/i, rfid: /карт|rfid/i, address: /адрес/i,
};
const CYR: Record<string, string> = { А: "A", Б: "B", В: "V", Г: "G", Д: "D", Е: "E" };
/** «5а», «5 А», «5-A» → «5-A» */
export function normClass(v: string) {
  const m = /^\s*(\d{1,2})\s*[-–. ]?\s*([A-Za-zА-Яа-яЁё]?)\s*$/.exec(v);
  if (!m) return "";
  const l = m[2].toUpperCase();
  return `${Number(m[1])}-${CYR[l] ?? (l || "A")}`;
}
/** «15.03.2015», «2015-03-15» или число Excel → «2015-03-15» */
function normDate(v: string) {
  v = v.trim();
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(v);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return m[0];
  if (/^\d{5}(\.\d+)?$/.test(v)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000); return d.toISOString().slice(0, 10); }
  return "";
}

export interface ImportResult { students: Student[]; classes: SchoolClass[]; skipped: { row: number; reason: string }[]; duplicates: number }

export function buildImport(rows: string[][], db: DB): ImportResult {
  const head = (rows[0] ?? []).map((h) => String(h ?? "").trim());
  const idx: Record<string, number> = {};
  for (const [k, re] of Object.entries(COLS)) idx[k] = head.findIndex((h) => re.test(h));
  if (idx.last < 0 || idx.first < 0 || idx.cls < 0) throw new Error("В первой строке нужны колонки «Фамилия», «Имя» и «Класс». Скачайте шаблон.");
  const get = (r: string[], k: string) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
  const T = today();
  const year = db.settings.year ?? "2026/27";
  let maxN = Math.max(0, ...db.students.map((s) => parseInt(s.id.slice(-4)) || 0));
  const prefix = `S-${T.slice(0, 4)}-`;
  const known = new Set(db.students.map((s) => `${s.last}|${s.first}|${s.classId}`.toLowerCase()));
  const classIds = new Set(db.classes.map((c) => c.id));
  const out: ImportResult = { students: [], classes: [], skipped: [], duplicates: 0 };
  const std = db.settings.stdTuition || 0;
  rows.slice(1).forEach((r, i) => {
    if (r.every((c) => !String(c ?? "").trim())) return;
    const line = i + 2;
    const last = get(r, "last"), first = get(r, "first"), classId = normClass(get(r, "cls"));
    if (!last || !first) { out.skipped.push({ row: line, reason: "не указаны фамилия или имя" }); return; }
    if (!classId) { out.skipped.push({ row: line, reason: `не распознан класс «${get(r, "cls")}»` }); return; }
    const key = `${last}|${first}|${classId}`.toLowerCase();
    if (known.has(key)) { out.duplicates++; return; }
    known.add(key);
    if (!classIds.has(classId)) { classIds.add(classId); out.classes.push({ id: classId, grade: parseInt(classId), teacherId: "", room: "", year }); }
    const patr = get(r, "patr");
    const tuition = Number(get(r, "tuition").replace(/[^\d]/g, "")) || std;
    const id = `${prefix}${String(++maxN).padStart(4, "0")}`;
    const g: Guardian = { id: `P-${id}`, name: get(r, "gName") || "—", relation: get(r, "gRel") || "Родитель", phone: get(r, "gPhone"), telegram: true, primary: true };
    const gender = /^ж|^f/i.test(get(r, "gender")) ? "F" : "M";
    out.students.push({
      id, last, first, patr, fullName: `${last} ${first} ${patr}`.trim(), classId, birth: normDate(get(r, "birth")), gender, address: get(r, "address"),
      rfid: get(r, "rfid"), hikId: get(r, "hik") || undefined, blocked: false, status: "active", guardians: [g],
      tuition, agreement: std && tuition < std ? "discount" : "standard", discountNote: std && tuition < std ? "Индивидуальные условия" : "—", discount: std && tuition < std ? Math.round((1 - tuition / std) * 100) : 0,
      billing: "monthly", paid: 0, dueDay: 20, installment: false, payStatus: "pending", lastPay: "", nextPay: "",
      mealPlan: "lunch", mealPaid: true, mealExempt: false, medical: "", diet: "", lessonPct: 100, today: { state: "absent" },
      enrolled: T, history: [`${year} — ${classId} класс (загружен из файла)`],
    });
  });
  return out;
}
