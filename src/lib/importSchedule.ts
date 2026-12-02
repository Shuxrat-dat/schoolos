/**
 * Массовое заполнение расписания и журнала уроков.
 *
 * 1) Расписание из Excel/CSV: одна строка — один урок. Колонки: Класс, День, Урок, Предмет, Учитель, Кабинет.
 *    Недостающие классы, предметы и карточки учителей создаются автоматически. Расписание классов из файла
 *    заменяется целиком (остальные классы не трогаются). Накладки учителя и кабинета показываются до загрузки.
 * 2) Журнал уроков по расписанию: записи «урок проведён/запланирован» на выбранные даты.
 */
import type { DB, Lesson, ScheduleItem, SchoolClass, Subject, Teacher } from "./types";
import { download, isoLocal } from "./utils";
import { normClass } from "./importStudents";
import { SLOT_TIMES } from "./seed";
import { today } from "./logic";

export const SCHEDULE_HEADERS = ["Класс", "День", "Урок", "Предмет", "Учитель", "Кабинет"];

export function downloadScheduleTemplate() {
  const rows = [SCHEDULE_HEADERS,
    ["5-А", "Понедельник", "1", "Математика", "Каримова Дилфуза Рустамовна", "201"],
    ["5-А", "Понедельник", "2", "Русский язык", "Иванова Ольга Петровна", "201"],
    ["5-А", "Вторник", "1", "Английский язык", "Назарова Севара", "305"],
    ["5-Б", "Понедельник", "1", "Русский язык", "Иванова Ольга Петровна", "202"],
  ];
  download("шаблон-расписание.csv", "﻿" + rows.map((r) => r.join(";")).join("\r\n"), "text/csv");
}

const DAY_WORDS: [number, string[]][] = [
  [1, ["пн", "пон", "понедельник", "du", "dush", "dushanba", "mon", "monday"]],
  [2, ["вт", "вто", "вторник", "se", "sesh", "seshanba", "tue", "tuesday"]],
  [3, ["ср", "сре", "среда", "chor", "chorshanba", "wed", "wednesday"]],
  [4, ["чт", "чет", "четверг", "pay", "payshanba", "thu", "thursday"]],
  [5, ["пт", "пят", "пятница", "ju", "juma", "fri", "friday"]],
  [6, ["сб", "суб", "суббота", "sh", "shanba", "sat", "saturday"]],
];
function parseDay(v: string): number {
  const x = v.trim().toLowerCase().replace(/[.‘'`’]/g, "");
  if (/^[1-6]$/.test(x)) return Number(x);
  for (const [n, words] of DAY_WORDS) if (words.includes(x) || words.some((w) => w.length > 3 && x.length > 3 && x.startsWith(w.slice(0, 4)))) return n;
  return 0;
}
const norm = (v: string) => v.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
const COLORS = ["#4f7d38", "#3478c6", "#d9822b", "#7c6bb8", "#d64545", "#2f8f4e", "#b4643f", "#5059a8", "#0e9f9a", "#c2185b"];

export interface ScheduleImport {
  items: ScheduleItem[]; classes: SchoolClass[]; subjects: Subject[]; teachers: Teacher[];
  skipped: { row: number; reason: string }[]; replaceClasses: string[]; warnings: string[];
}

export function buildScheduleImport(rows: string[][], db: DB): ScheduleImport {
  const out: ScheduleImport = { items: [], classes: [], subjects: [], teachers: [], skipped: [], replaceClasses: [], warnings: [] };
  if (rows.length < 2) { out.skipped.push({ row: 1, reason: "В файле нет строк с уроками" }); return out; }
  const head = rows[0].map((h) => norm(String(h ?? "")));
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const ci = { cls: col("класс", "sinf", "class"), day: col("день", "kun", "day"), slot: col("урок", "№", "dars", "lesson", "номер"), sub: col("предмет", "fan", "subject"), tch: col("учитель", "преподаватель", "o‘qituvchi", "oqituvchi", "teacher"), room: col("кабинет", "каб", "xona", "room") };
  const missing = (["cls", "day", "slot", "sub"] as const).filter((k) => ci[k] < 0);
  if (missing.length) { out.skipped.push({ row: 1, reason: `Нет колонок: ${missing.map((k) => ({ cls: "Класс", day: "День", slot: "Урок", sub: "Предмет" })[k]).join(", ")}` }); return out; }

  const subjects = [...db.subjects];
  const teachers = [...db.teachers];
  const classIds = new Set(db.classes.map((c) => c.id));
  const stamp = Date.now().toString(36);
  const findSubject = (name: string) => {
    const n = norm(name);
    let s = subjects.find((x) => norm(x.name) === n);
    if (!s) {
      s = { id: `sub-${stamp}-${subjects.length}`, name: name.trim(), hoursWeek: 0, grades: "", color: COLORS[subjects.length % COLORS.length] };
      subjects.push(s); out.subjects.push(s);
    }
    return s;
  };
  const findTeacher = (name: string, subject: string) => {
    const n = norm(name);
    if (!n) return undefined;
    // Полное совпадение ФИО, затем «Фамилия Имя» без отчества, затем однозначная фамилия.
    let t = teachers.find((x) => norm(x.name) === n) ?? teachers.find((x) => norm(x.name).startsWith(n + " ") || n.startsWith(norm(x.name) + " "));
    if (!t && n.split(" ").length === 1) { const sur = teachers.filter((x) => norm(x.name).split(" ")[0] === n); if (sur.length === 1) t = sur[0]; }
    if (!t) {
      t = { id: `T-${stamp}-${teachers.length}`, name: name.trim().replace(/\s+/g, " "), subjects: [subject], phone: "", email: "", status: "active", hired: today(), education: "", rate: 0 };
      teachers.push(t); out.teachers.push(t);
    }
    return t;
  };

  const seen = new Map<string, number>();
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const cell = (k: keyof typeof ci) => (ci[k] >= 0 ? String(r[ci[k]] ?? "").trim() : "");
    if (!r.some((c) => String(c ?? "").trim())) return;
    const cls = normClass(cell("cls"));
    const day = parseDay(cell("day"));
    const slotN = parseInt(cell("slot"), 10);
    const subName = cell("sub");
    if (!cls) { out.skipped.push({ row, reason: "не указан класс" }); return; }
    if (!day) { out.skipped.push({ row, reason: `не понятен день «${cell("day")}»` }); return; }
    if (!(slotN >= 1 && slotN <= SLOT_TIMES.length)) { out.skipped.push({ row, reason: `номер урока должен быть от 1 до ${SLOT_TIMES.length}` }); return; }
    if (!subName) { out.skipped.push({ row, reason: "не указан предмет" }); return; }
    const key = `${cls}|${day}|${slotN - 1}`;
    if (seen.has(key)) out.warnings.push(`Строка ${row}: у ${cls} уже есть урок в это время (строка ${seen.get(key)}) — оставлен последний`);
    seen.set(key, row);
    if (!classIds.has(cls)) {
      classIds.add(cls);
      out.classes.push({ id: cls, grade: parseInt(cls, 10) || 1, teacherId: "", room: cell("room"), year: db.settings.year ?? "" });
    }
    const sub = findSubject(subName);
    const tch = findTeacher(cell("tch"), sub.name);
    const item: ScheduleItem = { id: `SC-${cls}-${day}-${slotN - 1}`, classId: cls, day, slot: slotN - 1, subjectId: sub.id, teacherId: tch?.id ?? "", room: cell("room") };
    out.items = [...out.items.filter((x) => x.id !== item.id), item];
  });

  out.replaceClasses = [...new Set(out.items.map((x) => x.classId))];
  // Накладки: учитель или кабинет в двух классах одновременно (с учётом расписания других классов в базе).
  const keep = db.schedule.filter((x) => !out.replaceClasses.includes(x.classId));
  const all = [...keep, ...out.items];
  const tName = (id: string) => teachers.find((t) => t.id === id)?.name ?? id;
  const DAYS = ["", "пн", "вт", "ср", "чт", "пт", "сб"];
  for (const it of out.items) {
    const tClash = it.teacherId ? all.find((x) => x !== it && x.teacherId === it.teacherId && x.day === it.day && x.slot === it.slot) : undefined;
    if (tClash && (it.classId < tClash.classId || !out.items.includes(tClash))) out.warnings.push(`${tName(it.teacherId)}: ${DAYS[it.day]}, ${it.slot + 1} урок — одновременно в ${it.classId} и ${tClash.classId}`);
    const rClash = it.room ? all.find((x) => x !== it && x.room === it.room && x.day === it.day && x.slot === it.slot) : undefined;
    if (rClash && (it.classId < rClash.classId || !out.items.includes(rClash))) out.warnings.push(`Кабинет ${it.room}: ${DAYS[it.day]}, ${it.slot + 1} урок — одновременно ${it.classId} и ${rClash.classId}`);
  }
  return out;
}

/** Применяет загруженное расписание к базе. */
export function applyScheduleImport(d: DB, r: ScheduleImport): DB {
  return {
    ...d,
    classes: [...d.classes, ...r.classes.filter((c) => !d.classes.some((x) => x.id === c.id))].sort((a, b) => a.grade - b.grade || a.id.localeCompare(b.id)),
    subjects: [...d.subjects, ...r.subjects.filter((s) => !d.subjects.some((x) => x.id === s.id))],
    teachers: [...d.teachers, ...r.teachers.filter((t) => !d.teachers.some((x) => x.id === t.id))],
    schedule: [...d.schedule.filter((x) => !r.replaceClasses.includes(x.classId)), ...r.items],
  };
}

/* ---------- журнал уроков по расписанию ---------- */
function datesBetween(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(from + "T12:00:00"), end = new Date(to + "T12:00:00");
  for (let i = 0; d <= end && i < 400; i++) { out.push(isoLocal(d)); d.setDate(d.getDate() + 1); }
  return out;
}
/** Записи журнала уроков на период по расписанию. Уже существующие записи (дата + класс + номер урока) не дублируются. */
export function lessonsFromSchedule(db: DB, from: string, to: string, classId: string): Lesson[] {
  const T = today();
  const have = new Set(db.lessons.map((l) => `${l.date}|${l.classId}|${l.slot}`));
  const out: Lesson[] = [];
  for (const date of datesBetween(from, to)) {
    const dow = new Date(date + "T12:00:00").getDay();
    if (dow === 0) continue;
    for (const it of db.schedule) {
      if (it.day !== dow || (classId !== "all" && it.classId !== classId)) continue;
      const key = `${date}|${it.classId}|${it.slot}`;
      if (have.has(key)) continue;
      have.add(key);
      out.push({ id: `L-${date}-${it.classId}-${it.slot}`, date, classId: it.classId, subjectId: it.subjectId, teacherId: it.teacherId, topic: "", status: date < T ? "conducted" : "planned", slot: it.slot });
    }
  }
  return out;
}
