export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

/** Локальная дата в формате YYYY-MM-DD. */
export function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** Текущая дата (по часам устройства). Смена дня обрабатывается в хранилище при запуске. */
export const TODAY = isoLocal(new Date());

export function uzs(n: number, short = false) {
  if (short) {
    if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1).replace(".0", "")} млрд`;
    if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace(".0", "")} млн`;
    if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)} тыс`;
  }
  return n.toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " UZS";
}
export const num = (n: number) => n.toLocaleString("ru-RU").replace(/\u00a0/g, " ");

export function fmtDate(iso: string) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}
export const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const DOW = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
export const MONTHS_NOM = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
/** День недели TODAY в нумерации расписания: 1 = понедельник … 7 = воскресенье. */
export function todayDow() { const d = new Date(TODAY + "T12:00:00").getDay(); return d === 0 ? 7 : d; }
/** «ноябрь 2026» — текущий учётный месяц. */
export function monthLabel(iso = TODAY) { return `${MONTHS_NOM[parseInt(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`; }
/** Рабочие дни (пн–пт) текущего месяца: все и прошедшие до сегодняшнего включительно. */
export function workdaysOfMonth(iso = TODAY) {
  const y = parseInt(iso.slice(0, 4)), m = parseInt(iso.slice(5, 7)) - 1, today = parseInt(iso.slice(8, 10));
  const all: number[] = [];
  for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) { const w = new Date(y, m, d).getDay(); if (w >= 1 && w <= 5) all.push(d); }
  return { all, passed: all.filter((d) => d <= today) };
}
export function longDate(iso: string) {
  const d = new Date(iso + "T12:00:00");
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function nowHM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
export function age(birth: string) {
  return Math.floor((new Date(TODAY).getTime() - new Date(birth).getTime()) / (365.25 * 864e5));
}

export function download(name: string, content: string, mime: string) {
  const blob = new Blob(["\ufeff" + content], { type: mime + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
export function exportRows(rows: Record<string, string | number>[], name: string, kind: "csv" | "xls" = "csv") {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  if (kind === "csv") {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    download(`${name}.csv`, [keys.map(esc).join(";"), ...rows.map((r) => keys.map((k) => esc(r[k])).join(";"))].join("\n"), "text/csv");
  } else {
    const html = `<table><tr>${keys.map((k) => `<th>${k}</th>`).join("")}</tr>${rows.map((r) => `<tr>${keys.map((k) => `<td>${r[k]}</td>`).join("")}</tr>`).join("")}</table>`;
    download(`${name}.xls`, html, "application/vnd.ms-excel");
  }
}

const GRADS = [
  ["#6366f1", "#8b5cf6"], ["#0ea5e9", "#6366f1"], ["#10b981", "#0ea5e9"], ["#f59e0b", "#ef4444"],
  ["#ec4899", "#8b5cf6"], ["#14b8a6", "#22c55e"], ["#f97316", "#ec4899"], ["#3b82f6", "#06b6d4"],
];
export function gradFor(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const g = GRADS[h % GRADS.length];
  return `linear-gradient(135deg, ${g[0]}, ${g[1]})`;
}
export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p[1]?.[0] ?? "")).toUpperCase();
}
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
