/**
 * Инструменты ИИ-помощника. Выполняются в браузере над данными, которые пользователю уже доступны
 * (права роли соблюдаются сервером при выдаче данных и при сохранении изменений).
 * Каждый инструмент возвращает: data — краткий ответ для модели, card — что показать в чате.
 */
import type { DB, Student, SchoolClass } from "./types";
import { remaining, today } from "./logic";
import { SLOT_TIMES } from "./seed";
import { buildImport, normClass } from "./importStudents";
import { ALL_ITEMS } from "./app";

export type AgentCard =
  | { kind: "students"; title: string; items: { id: string; name: string; classId: string; note: string }[] }
  | { kind: "class"; classId: string; teacher: string; total: number; present: number; debtors: number }
  | { kind: "draft"; student: Student; newClass?: SchoolClass; problems: string[] }
  | { kind: "nav"; path: string; label: string }
  | { kind: "lines"; title: string; lines: string[] };
export interface ToolResult { data: Record<string, unknown>; card?: AgentCard; navigate?: string }

const norm = (v: string) => v.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}+ ]/gu, " ").replace(/\s+/g, " ").trim();
const digits = (v: string) => v.replace(/\D/g, "");
const name = (s: Student) => `${s.last} ${s.first}`;
const state = (s: Student) => (s.today.state === "in" ? `в школе с ${s.today.inAt}` : s.today.state === "out" ? `ушёл в ${s.today.outAt}` : "не пришёл");

/** Поиск учеников: все слова запроса должны встретиться в ФИО/ID/карте/телефоне родителя. Используется и в мгновенном поиске. */
export function searchStudents(db: DB, query: string, classId?: string, limit = 8): Student[] {
  const q = norm(query);
  const cls = classId ? normClass(classId) || classId.toUpperCase() : "";
  const words = q.split(" ").filter(Boolean);
  const qd = digits(query);
  if (!words.length && !cls) return [];
  const scored = db.students.filter((s) => s.status !== "transferred" && (!cls || s.classId === cls)).map((s) => {
    const hay = norm(`${s.last} ${s.first} ${s.patr} ${s.id} ${s.rfid} ${s.classId}`);
    const phones = s.guardians.map((g) => digits(g.phone)).join(" ");
    let score = 0;
    for (const w of words) {
      if (hay.split(" ").some((t) => t.startsWith(w))) score += 3;
      else if (hay.includes(w)) score += 1;
      else if (qd.length >= 4 && phones.includes(qd)) score += 3;
      else return { s, score: -1 };
    }
    if (norm(s.last).startsWith(words[0] ?? "")) score += 1;
    return { s, score };
  }).filter((x) => x.score >= 0);
  return scored.sort((a, b) => b.score - a.score || a.s.last.localeCompare(b.s.last)).slice(0, limit).map((x) => x.s);
}
export function findClassId(db: DB, v: string) {
  const c = normClass(v) || v.trim().toUpperCase();
  return db.classes.find((x) => x.id === c)?.id ?? db.classes.find((x) => x.id.replace("-", "") === c.replace("-", ""))?.id;
}
/** Разделы программы, подходящие под запрос (для мгновенного поиска). */
export function searchPages(query: string, allowed: string[]) {
  const q = norm(query);
  if (q.length < 2) return [];
  return ALL_ITEMS.filter((i) => allowed.includes(i.href) && norm(i.ru).includes(q)).slice(0, 4);
}

const DAYS = ["", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];

export function runTool(nameOf: string, args: Record<string, unknown>, db: DB, allowed: string[]): ToolResult {
  const str = (k: string) => String(args[k] ?? "").trim();
  switch (nameOf) {
    case "find_students": {
      const list = searchStudents(db, str("query"), str("classId") || undefined, 10);
      return {
        data: { found: list.length, students: list.map((s) => ({ id: s.id, name: `${s.last} ${s.first} ${s.patr}`.trim(), classId: s.classId, today: state(s) })) },
        card: list.length ? { kind: "students", title: `Найдено: ${list.length}`, items: list.map((s) => ({ id: s.id, name: name(s), classId: s.classId, note: state(s) })) } : undefined,
      };
    }
    case "get_student": {
      const s = db.students.find((x) => x.id.toLowerCase() === str("id").toLowerCase());
      if (!s) return { data: { error: "Ученик не найден" } };
      return { data: { id: s.id, name: s.fullName, classId: s.classId, birth: s.birth, today: state(s), late: !!s.today.late,
        parents: s.guardians.map((g) => ({ name: g.name, relation: g.relation, phone: g.phone, telegram: g.telegram })),
        tuitionPerMonth: s.tuition, payStatus: s.payStatus, debt: remaining(s), nextPay: s.nextPay, mealPlan: s.mealPlan, mealPaid: s.mealPaid, medical: s.medical || undefined, diet: s.diet || undefined },
        card: { kind: "students", title: "Ученик", items: [{ id: s.id, name: name(s), classId: s.classId, note: state(s) }] } };
    }
    case "find_class": {
      const id = findClassId(db, str("classId"));
      if (!id) return { data: { error: `Класс «${str("classId")}» не найден`, classes: db.classes.map((c) => c.id) } };
      const c = db.classes.find((x) => x.id === id)!;
      const st = db.students.filter((s) => s.classId === id && s.status === "active");
      const t = db.teachers.find((x) => x.id === c.teacherId)?.name ?? "не назначен";
      const present = st.filter((s) => s.today.state !== "absent").length, debtors = st.filter((s) => s.payStatus === "overdue").length;
      return { data: { classId: id, classTeacher: t, students: st.length, presentToday: present, absentToday: st.length - present, debtors, room: c.room },
        card: { kind: "class", classId: id, teacher: t, total: st.length, present, debtors } };
    }
    case "find_teacher": {
      const q = norm(str("query"));
      const list = db.teachers.filter((t) => norm(`${t.name} ${t.subjects.join(" ")}`).includes(q)).slice(0, 8);
      return { data: { found: list.length, teachers: list.map((t) => ({ id: t.id, name: t.name, subjects: t.subjects, phone: t.phone, status: t.status, homeroom: db.classes.filter((c) => c.teacherId === t.id).map((c) => c.id) })) },
        card: list.length ? { kind: "lines", title: "Учителя", lines: list.map((t) => `${t.name}${t.subjects.length ? ` — ${t.subjects.join(", ")}` : ""}${t.phone ? ` · ${t.phone}` : ""}`) } : undefined };
    }
    case "school_today": {
      const st = db.students.filter((s) => s.status === "active");
      const present = st.filter((s) => s.today.state !== "absent").length;
      return { data: { date: today(), students: st.length, present, absent: st.length - present, late: st.filter((s) => s.today.late && s.today.state !== "absent").length, inSchoolNow: st.filter((s) => s.today.state === "in").length, debtors: st.filter((s) => s.payStatus === "overdue").length, classes: db.classes.length, teachers: db.teachers.length } };
    }
    case "list_absent": {
      const id = str("classId") ? findClassId(db, str("classId")) : undefined;
      const list = db.students.filter((s) => s.status === "active" && s.today.state === "absent" && (!id || s.classId === id)).sort((a, b) => a.classId.localeCompare(b.classId) || a.last.localeCompare(b.last));
      return { data: { count: list.length, students: list.slice(0, 40).map((s) => ({ name: name(s), classId: s.classId, excused: !!s.today.excused })) },
        card: list.length ? { kind: "students", title: `Не пришли: ${list.length}`, items: list.slice(0, 30).map((s) => ({ id: s.id, name: name(s), classId: s.classId, note: s.today.excused ? "уважительная" : "" })) } : undefined };
    }
    case "list_debtors": {
      const id = str("classId") ? findClassId(db, str("classId")) : undefined;
      const list = db.students.filter((s) => s.payStatus === "overdue" && (!id || s.classId === id)).sort((a, b) => remaining(b) - remaining(a));
      const sum = list.reduce((a, s) => a + remaining(s), 0);
      return { data: { count: list.length, total: sum, students: list.slice(0, 30).map((s) => ({ name: name(s), classId: s.classId, debt: remaining(s) })) },
        card: list.length ? { kind: "students", title: `Должники: ${list.length}`, items: list.slice(0, 30).map((s) => ({ id: s.id, name: name(s), classId: s.classId, note: `${remaining(s).toLocaleString("ru-RU")} сум` })) } : undefined };
    }
    case "get_schedule": {
      const id = findClassId(db, str("classId"));
      if (!id) return { data: { error: `Класс «${str("classId")}» не найден` } };
      const dNow = new Date().getDay();
      const day = Number(args.day) || (dNow === 0 ? 1 : dNow);
      const list = db.schedule.filter((x) => x.classId === id && x.day === day).sort((a, b) => a.slot - b.slot);
      const tname = (tid: string) => db.teachers.find((t) => t.id === tid)?.name.split(" ").slice(0, 2).join(" ");
      const lines = list.map((x) => `${x.slot + 1}) ${SLOT_TIMES[x.slot]} ${db.subjects.find((q) => q.id === x.subjectId)?.name ?? "—"}${x.room ? `, каб. ${x.room}` : ""}${tname(x.teacherId) ? ` — ${tname(x.teacherId)}` : ""}`);
      return { data: { classId: id, day: DAYS[day], lessons: lines }, card: lines.length ? { kind: "lines", title: `${id}, ${DAYS[day]}`, lines } : undefined };
    }
    case "open_page": {
      const path = "/" + str("path").replace(/^\/+/, "");
      const base = "/" + (path.split("/")[1] ?? "");
      if (!allowed.includes(base)) return { data: { error: "Этот раздел недоступен для вашей роли" } };
      const sid = base === "/students" ? path.split("/")[2] : "";
      const st = sid ? db.students.find((s) => s.id === sid) : undefined;
      if (sid && !st) return { data: { error: "Ученик не найден" } };
      const label = st ? `Карточка: ${name(st)}` : path.startsWith("/classes/") ? `Класс ${path.split("/")[2]}` : ALL_ITEMS.find((i) => i.href === base)?.ru ?? path;
      return { data: { opened: path }, navigate: path, card: { kind: "nav", path, label } };
    }
    case "add_student": {
      if (!allowed.includes("/students")) return { data: { error: "Нет прав добавлять учеников" } };
      const head = ["Фамилия", "Имя", "Отчество", "Класс", "Дата рождения", "Пол", "Родитель (ФИО)", "Кем приходится", "Телефон родителя", "Стоимость обучения"];
      const row = [str("last"), str("first"), str("patr"), str("classId"), str("birth"), str("gender") === "F" ? "Ж" : str("gender") === "M" ? "М" : "", str("parentName"), str("parentRelation"), str("parentPhone"), args.tuition ? String(args.tuition) : ""];
      const r = buildImport([head, row], db);
      if (!r.students.length) return { data: { error: r.skipped[0]?.reason ?? (r.duplicates ? "Такой ученик уже есть в этом классе" : "Не удалось подготовить карточку") } };
      const s = r.students[0];
      const problems = [!str("parentPhone") && "не указан телефон родителя (нужен для Telegram-бота)", !str("birth") && "не указана дата рождения"].filter(Boolean) as string[];
      return { data: { status: "Карточка подготовлена и показана пользователю. Ученик будет добавлен, когда пользователь нажмёт «Добавить».", name: s.fullName, classId: s.classId, newClass: r.classes.length ? r.classes[0].id : undefined, missing: problems },
        card: { kind: "draft", student: s, newClass: r.classes[0], problems } };
    }
  }
  return { data: { error: `Неизвестный инструмент ${nameOf}` } };
}
