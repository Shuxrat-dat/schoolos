"use client";
import { useSyncExternalStore } from "react";
import { buildSeed } from "./seed";
import { TODAY, addDays, hash } from "./utils";

/* ---------- типы новых модулей ---------- */
export interface Question { id: string; text: string; options: string[]; correct: number }
export interface Quiz { id: string; title: string; subjectId: string; grade: string; kind: "test" | "olympiad"; date: string; status: "open" | "upcoming" | "closed"; duration: number; questions: Question[] }
export interface QuizResult { id: string; quizId: string; studentId: string; score: number; total: number; date: string; place?: number }
export interface Book { id: string; title: string; author: string; year: number; category: string; copies: number; isbn: string }
export interface Loan { id: string; bookId: string; studentId: string; issued: string; due: string; returned?: string }
export interface Club { id: string; name: string; teacherId: string; day: number; time: string; room: string; price: number; capacity: number; enrolled: string[]; desc: string; att: Record<string, string[]> }
export interface Req { id: string; kind: "repair" | "purchase"; title: string; room: string; priority: "low" | "mid" | "high"; status: "new" | "work" | "done"; cost: number; created: string; assignee: string; note: string }
export interface OrderItem { stockId: string; name: string; qty: number; unit: string; price: number }
export interface Order { id: string; items: OrderItem[]; supplier: string; status: "draft" | "sent" | "received"; created: string; total: number; auto: boolean }
export interface Handoff { id: string; from: string; studentId: string; text: string; created: string; status: "open" | "done" }
export interface Trusted { id: string; name: string; relation: string; phone: string; doc: string }
export interface Pickup { id: string; code: string; studentId: string; personId: string; personName: string; relation: string; phone: string; created: string; until: string; status: "pending" | "done" | "denied"; handledAt?: string; reason?: string; by?: string }

export interface Extra {
  quizzes: Quiz[]; results: QuizResult[]; books: Book[]; loans: Loan[]; clubs: Club[]; requests: Req[]; orders: Order[]; handoffs: Handoff[];
  timesheet: Record<string, string>; adj: Record<string, { bonus: number; fine: number }>; payrollApproved: boolean; autoOrder: boolean;
  /** Позиции, по которым пользователь удалил черновик автозаказа: stockId → дата. В этот день автозаказ их не создаёт. */
  autoSkip?: Record<string, string>;
  trusted: Record<string, Trusted[]>; pickups: Pickup[];
  leads: Lead[]; conduct: Conduct[];
  /** Личные задачи учителя: teacherId → список */
  teacherTasks?: Record<string, TeacherTask[]>;
  /** Документы учеников: studentId → название документа → файл */
  docs: Record<string, Record<string, StudentDoc>>;
  /** Учётный день: при смене дня просроченные коды выхода снимаются */
  day?: string;
}
export interface TeacherTask { id: string; text: string; due: string; done: boolean }
export interface StudentDoc { file: string; size: number; date: string; dataUrl?: string }
export type LeadStage = "new" | "trial" | "contract" | "enrolled" | "lost";
export interface Lead { id: string; child: string; birth: string; grade: number; parent: string; phone: string; source: string; stage: LeadStage; created: string; trialDate?: string; tuition: number; note: string; studentId?: string }
export interface Conduct { id: string; studentId: string; points: number; kind: string; note: string; date: string; by: string; award?: boolean }
export const CONDUCT_KINDS: [string, number, boolean][] = [
  ["Победа в олимпиаде", 10, true], ["Помощь однокласснику", 3, false], ["Активность на уроке", 2, false], ["Участие в мероприятии", 4, false], ["Грамота / сертификат", 8, true],
  ["Опоздание", -1, false], ["Нарушение дисциплины", -3, false], ["Невыполненное ДЗ", -2, false], ["Неуважение к учителю", -5, false],
];

export const SUPPLIERS: Record<string, [string, number]> = {
  "Рис «Девзира»": ["Агро-Базар", 14500], Говядина: ["Мясной двор", 92000], "Курица (филе)": ["Мясной двор", 48000], Картофель: ["Агро-Базар", 5200], Морковь: ["Агро-Базар", 4800], "Лук репчатый": ["Агро-Базар", 3900],
  "Мука пшеничная": ["Оши-Нон", 7200], "Масло подсолнечное": ["Оши-Нон", 21000], "Молоко 2.5%": ["Сут-Маркет", 8900], Кефир: ["Сут-Маркет", 9500], Яйца: ["Паррандахона", 1300], Гречка: ["Агро-Базар", 13800], Макароны: ["Оши-Нон", 9800], Яблоки: ["Агро-Базар", 8200],
};


const q = (id: string, text: string, options: string[], correct: number): Question => ({ id, text, options, correct });

function seedExtra(): Extra {
  const db = buildSeed();
  const ids = db.students.map((s) => s.id);
  const pickId = (n: number, k: string) => ids[hash(k + n) % ids.length];
  const quizzes: Quiz[] = [
    { id: "Q-1", title: "Дроби и проценты", subjectId: "math", grade: "5–6", kind: "test", date: TODAY, status: "open", duration: 20, questions: [
      q("a", "Сколько будет 3/4 + 1/4?", ["1/2", "1", "4/8", "3/16"], 1), q("b", "Сколько процентов составляет 1/5?", ["5%", "15%", "20%", "25%"], 2), q("c", "Найдите 10% от 350", ["3,5", "35", "350", "0,35"], 1), q("d", "Какая дробь больше?", ["2/5", "3/7", "1/3", "1/4"], 1), q("e", "0,75 — это…", ["3/5", "7/5", "3/4", "5/7"], 2)] },
    { id: "Q-2", title: "Present Perfect", subjectId: "eng", grade: "7–9", kind: "test", date: addDays(TODAY, -3), status: "open", duration: 15, questions: [
      q("a", "She ___ already finished her homework.", ["have", "has", "had", "is"], 1), q("b", "I ___ never been to London.", ["has", "have", "am", "did"], 1), q("c", "Choose the correct form:", ["He has went", "He has gone", "He have gone", "He gone"], 1), q("d", "They ___ lived here since 2020.", ["has", "are", "have", "did"], 2)] },
    { id: "Q-3", title: "Основы алгоритмов", subjectId: "inf", grade: "8–11", kind: "test", date: addDays(TODAY, -6), status: "closed", duration: 25, questions: [
      q("a", "Как называется конечная последовательность действий для решения задачи?", ["Программа", "Алгоритм", "Файл", "Протокол"], 1), q("b", "Сколько бит в одном байте?", ["4", "8", "16", "10"], 1), q("c", "Какой цикл выполняется минимум один раз?", ["for", "while", "do…while", "foreach"], 2)] },
    { id: "Q-4", title: "Математическая олимпиада «Навоий-2026»", subjectId: "alg", grade: "7–11", kind: "olympiad", date: addDays(TODAY, -12), status: "closed", duration: 90, questions: [q("a", "Решите: x² − 5x + 6 = 0", ["2 и 3", "1 и 6", "−2 и −3", "5 и 1"], 0), q("b", "Сумма углов треугольника", ["90°", "180°", "270°", "360°"], 1)] },
    { id: "Q-5", title: "Олимпиада по физике «Ньютон»", subjectId: "phy", grade: "9–11", kind: "olympiad", date: addDays(TODAY, 9), status: "upcoming", duration: 90, questions: [q("a", "Единица силы в СИ", ["Джоуль", "Ньютон", "Ватт", "Паскаль"], 1)] },
    { id: "Q-6", title: "Knowledge Cup — English", subjectId: "eng", grade: "5–8", kind: "olympiad", date: addDays(TODAY, 21), status: "upcoming", duration: 60, questions: [q("a", "Plural of «child»", ["childs", "children", "childes", "child"], 1)] },
  ];
  const results: QuizResult[] = [];
  let r = 0;
  quizzes.filter((x) => x.status !== "upcoming").forEach((z) => {
    const pool = Array.from({ length: z.kind === "olympiad" ? 14 : 28 }, (_, i) => pickId(i, z.id));
    [...new Set(pool)].forEach((sid, i) => { const sc = Math.min(z.questions.length, Math.round(z.questions.length * (0.35 + (hash(sid + z.id) % 65) / 100))); results.push({ id: `R-${++r}`, quizId: z.id, studentId: sid, score: sc, total: z.questions.length, date: z.date, place: undefined }); void i; });
    if (z.kind === "olympiad") results.filter((x) => x.quizId === z.id).sort((a, b) => b.score - a.score).slice(0, 3).forEach((x, i) => (x.place = i + 1));
  });
  const B: [string, string, number, string, number][] = [
    ["Хамса", "Алишер Навои", 1485, "Классика", 6], ["Минувшие дни", "Абдулла Кодирий", 1925, "Классика", 5], ["Белый пароход", "Чингиз Айтматов", 1970, "Классика", 4], ["Джамиля", "Чингиз Айтматов", 1958, "Классика", 4],
    ["Капитанская дочка", "А. С. Пушкин", 1836, "Классика", 5], ["Маленький принц", "А. де Сент-Экзюпери", 1943, "Детская", 7], ["Гарри Поттер и философский камень", "Дж. К. Роулинг", 1997, "Детская", 6], ["Приключения Тома Сойера", "Марк Твен", 1876, "Детская", 5],
    ["Алгебра, 9 класс", "Коллектив авторов", 2022, "Учебник", 12], ["Физика, 10 класс", "Коллектив авторов", 2023, "Учебник", 10], ["Химия, 8 класс", "Коллектив авторов", 2021, "Учебник", 10], ["История Узбекистана", "Ш. Мирзиёев и др.", 2023, "Учебник", 8],
    ["Занимательная математика", "Я. Перельман", 1925, "Наука", 4], ["Занимательная физика", "Я. Перельман", 1913, "Наука", 4], ["Атлас мира", "Картография", 2020, "Справочник", 3], ["Орфографический словарь", "Коллектив авторов", 2019, "Справочник", 5],
    ["Сказки народов Узбекистана", "Народное творчество", 2018, "Детская", 8], ["Алпомиш", "Народный эпос", 2017, "Классика", 5], ["Python для детей", "Дж. Брайсон", 2019, "Наука", 4], ["Робототехника для школьников", "А. Иванов", 2021, "Наука", 3],
    ["Война и мир", "Л. Н. Толстой", 1869, "Классика", 3], ["Преступление и наказание", "Ф. М. Достоевский", 1866, "Классика", 3], ["Старик и море", "Эрнест Хемингуэй", 1952, "Классика", 3], ["Английская грамматика в использовании", "Р. Мерфи", 2019, "Учебник", 6],
  ];
  const books: Book[] = B.map(([title, author, year, category, copies], i) => ({ id: `BK-${String(i + 1).padStart(3, "0")}`, title, author, year, category, copies, isbn: `978-9943-${1000 + i}-${i % 10}` }));
  const loans: Loan[] = [];
  for (let i = 0; i < 34; i++) {
    const b = books[hash("l" + i) % books.length];
    const issued = addDays(TODAY, -(2 + (hash("d" + i) % 30)));
    const due = addDays(issued, 14);
    const ret = i % 3 === 0 ? addDays(issued, 5 + (i % 9)) : undefined;
    loans.push({ id: `LN-${i + 1}`, bookId: b.id, studentId: pickId(i, "loan"), issued, due, returned: ret });
  }
  const CL: [string, string, number, string, string, number, number, string][] = [
    ["Шахматы", "T-10", 2, "15:00", "205", 150000, 16, "Турнирная подготовка, разряды"], ["Робототехника", "T-17", 4, "15:30", "Компьютерный класс 1", 350000, 12, "Arduino и LEGO Education"], ["Футбол", "T-19", 3, "15:30", "Спортзал", 200000, 24, "Команда школы, матчи по субботам"],
    ["Рисование", "T-21", 5, "15:00", "206", 180000, 14, "Живопись и графика"], ["Хор и вокал", "T-21", 1, "15:30", "Актовый зал", 160000, 20, "Народные и современные песни"], ["English Speaking Club", "T-11", 3, "15:00", "104", 250000, 15, "Разговорный английский с носителем"],
    ["Программирование на Python", "T-18", 2, "16:00", "Компьютерный класс 2", 400000, 12, "От переменных до игры"], ["Бальные танцы", "T-20", 5, "16:00", "Спортзал", 220000, 18, "Постановка к празднику"],
  ];
  const clubs: Club[] = CL.map(([name, teacherId, day, time, room, price, capacity, desc], i) => {
    const n = Math.min(capacity, 6 + (hash("c" + i) % (capacity - 5)));
    const enrolled = [...new Set(Array.from({ length: n + 4 }, (_, k) => pickId(k, "club" + i)))].slice(0, n);
    const att: Record<string, string[]> = {};
    [-14, -7, 0].forEach((off) => { const d = addDays(TODAY, off - ((new Date(TODAY + "T12:00:00").getDay() + 6) % 7) + (day - 1)); if (d <= TODAY) att[d] = enrolled.filter((s) => hash(s + d) % 10 > 1); });
    return { id: `CL-${i + 1}`, name, teacherId, day, time, room, price, capacity, enrolled, desc, att };
  });
  const RQ: [Req["kind"], string, string, Req["priority"], Req["status"], number, string][] = [
    ["repair", "Не закрывается окно", "204", "mid", "work", 150000, "Салимов Ж."], ["repair", "Течёт кран в санузле 1 этажа", "Санузел", "high", "new", 300000, "Салимов Ж."], ["repair", "Перегорели лампы в коридоре", "2 этаж", "low", "done", 120000, "Салимов Ж."],
    ["repair", "Не работает проектор", "Лаб. физики", "mid", "new", 800000, "Каримов А."], ["repair", "Заедает турникет «Доп. вход»", "Холл", "high", "work", 0, "Каримов А."], ["repair", "Скрипит дверь спортзала", "Спортзал", "low", "done", 60000, "Салимов Ж."],
    ["purchase", "Маркеры для досок (50 шт.)", "—", "mid", "work", 450000, "Салимов Ж."], ["purchase", "Бумага А4 (20 пачек)", "—", "low", "new", 900000, "Исмоилова С."], ["purchase", "Мячи волейбольные (6 шт.)", "Спортзал", "mid", "new", 720000, "Салимов Ж."],
    ["purchase", "Реагенты для лаборатории химии", "Лаб. химии", "high", "work", 2100000, "Салимов Ж."], ["purchase", "Ноутбуки для кружка робототехники (3 шт.)", "Компьютерный класс 1", "mid", "new", 18000000, "Каримов А."], ["purchase", "Моющие средства", "—", "low", "done", 380000, "Салимов Ж."],
  ];
  const requests: Req[] = RQ.map(([kind, title, room, priority, status, cost, assignee], i) => ({ id: `RQ-${i + 1}`, kind, title, room, priority, status, cost, assignee, created: addDays(TODAY, -(1 + (i * 2) % 18)), note: "" }));
  const orders: Order[] = [
    { id: "OR-1", items: [{ stockId: "SK-1", name: "Рис «Девзира»", qty: 100, unit: "кг", price: 14500 }, { stockId: "SK-4", name: "Картофель", qty: 150, unit: "кг", price: 5200 }], supplier: "Агро-Базар", status: "received", created: addDays(TODAY, -9), total: 2230000, auto: false },
    { id: "OR-2", items: [{ stockId: "SK-2", name: "Говядина", qty: 40, unit: "кг", price: 92000 }], supplier: "Мясной двор", status: "sent", created: addDays(TODAY, -1), total: 3680000, auto: true },
  ];
  // Безопасный выход: доп. доверенные лица и коды на сегодня
  const trusted: Record<string, Trusted[]> = {
    "S-2026-0001": [{ id: "TR-1", name: "Рахимова Мунира Каримовна", relation: "Бабушка", phone: "+998 90 311 22 45", doc: "AB 1234567" }, { id: "TR-2", name: "Турсунов Ильхом", relation: "Водитель семьи", phone: "+998 93 540 18 02", doc: "AC 7654321" }],
  };
  const inSchool = db.students.filter((s) => s.today.state === "in" && s.id !== "S-2026-0001");
  const pickups: Pickup[] = [];
  const az = db.students.find((s) => s.id === "S-2026-0001")!;
  pickups.push({ id: "PK-1", code: "482915", studentId: az.id, personId: "TR-1", personName: "Рахимова Мунира Каримовна", relation: "Бабушка", phone: "+998 90 311 22 45", created: "08:40", until: "18:00", status: "pending" });
  inSchool.slice(0, 7).forEach((s, i) => {
    const g = s.guardians[i % s.guardians.length];
    const done = i >= 4;
    pickups.push({ id: `PK-${i + 2}`, code: String(100000 + (hash(s.id + "pk") % 900000)), studentId: s.id, personId: g.id, personName: g.name, relation: g.relation, phone: g.phone, created: `0${8 + (i % 2)}:${String(10 + i * 7).padStart(2, "0")}`, until: "18:00", status: i === 6 ? "denied" : done ? "done" : "pending", handledAt: done ? `1${i % 2 ? 0 : 1}:${String(5 + i * 6).padStart(2, "0")}` : undefined, reason: i === 6 ? "Лицо не совпадает с фото" : undefined, by: done ? "Турдиев М." : undefined });
  });
  // Приём новых учеников
  const LD: [string, number, string, string, string, LeadStage, string][] = [
    ["Юсупова Амина", 1, "Юсупов Рустам", "+998 90 112 33 44", "Instagram", "new", ""], ["Каримов Самир", 3, "Каримова Дилноза", "+998 93 455 12 09", "Рекомендация", "new", "Брат учится в 7-A"],
    ["Ахмедова Сафия", 1, "Ахмедов Бобур", "+998 97 778 90 12", "Сайт", "new", ""], ["Рашидов Тимур", 5, "Рашидова Нигора", "+998 99 301 45 67", "Telegram", "trial", "Переход из госшколы"],
    ["Нурматова Лейла", 2, "Нурматов Акмал", "+998 91 234 56 78", "Instagram", "trial", ""], ["Абдуллаев Карим", 8, "Абдуллаева Феруза", "+998 94 876 54 32", "День открытых дверей", "trial", "Интерес к робототехнике"],
    ["Исмоилов Дамир", 1, "Исмоилова Шахло", "+998 90 555 01 23", "Рекомендация", "contract", ""], ["Хасанова Мира", 4, "Хасанов Улугбек", "+998 93 222 33 11", "Сайт", "contract", "Скидка 10% по договорённости"],
    ["Саидов Арслан", 6, "Саидова Малика", "+998 97 101 20 30", "Instagram", "enrolled", ""], ["Турсунова Зарина", 1, "Турсунов Шерзод", "+998 99 707 08 09", "Telegram", "enrolled", ""],
    ["Мирзаев Ислом", 9, "Мирзаева Гулноза", "+998 91 404 50 60", "Сайт", "lost", "Выбрали школу ближе к дому"], ["Норматова Ясмина", 2, "Норматов Фарход", "+998 94 909 80 70", "Рекомендация", "lost", "Дорого"],
  ];
  const leads: Lead[] = LD.map(([child, grade, parent, phone, source, stage, note], i) => ({ id: `LD-${i + 1}`, child, birth: `${2019 - grade + 1}-0${1 + (i % 9)}-1${i % 9}`, grade, parent, phone, source, stage, created: addDays(TODAY, -(1 + i * 3)), trialDate: stage === "trial" ? addDays(TODAY, 1 + (i % 4)) : undefined, tuition: 2000000, note }));
  // Поведение и достижения
  const conduct: Conduct[] = [];
  const teachersN = ["Каримова Д.", "Ахмедов Ж.", "Абдуллаева Г.", "Саидов Ф.", "Назарова С."];
  for (let i = 0; i < 90; i++) {
    const sid = i < 6 ? "S-2026-0001" : pickId(i, "cd");
    const k = CONDUCT_KINDS[i < 6 ? [2, 1, 4, 5, 3, 2][i] : hash("k" + i) % CONDUCT_KINDS.length];
    conduct.push({ id: `CD-${i + 1}`, studentId: sid, points: k[1], kind: k[0], note: k[2] ? "Городской этап" : "", date: addDays(TODAY, -(hash("dt" + i) % 40)), by: teachersN[i % teachersN.length], award: k[2] });
  }
  return { day: TODAY, docs: {}, leads, conduct, trusted, pickups, quizzes, results, books, loans, clubs, requests, orders, handoffs: [{ id: "HF-1", from: "Алиева Нигора", studentId: "S-2026-0001", text: "Можно ли перевести ребёнка на продлёнку со следующей недели?", created: addDays(TODAY, -1) + " 17:20", status: "open" }], timesheet: {}, adj: {}, payrollApproved: false, autoOrder: true };
}

/* ---------- внешнее хранилище (общее для всех страниц) ---------- */
/** Пустые данные модулей — для новой школы. */
export function emptyExtra(): Extra {
  return { day: TODAY, docs: {}, leads: [], conduct: [], trusted: {}, pickups: [], quizzes: [], results: [], books: [], loans: [], clubs: [], requests: [], orders: [], handoffs: [], timesheet: {}, adj: {}, payrollApproved: false, autoOrder: true, teacherTasks: {}, autoSkip: {} };
}
/** Демонстрационные данные модулей (режим обучения персонала). */
export const demoExtra = seedExtra;

// Данные хранятся на сервере; здесь — копия, полученная после входа (синхронизация — в lib/store.tsx).
let state: Extra | null = null;
let blank: Extra | null = null;
const subs = new Set<() => void>();
const current = () => state ?? (blank ??= emptyExtra());
/** Подписка на изменения данных модулей (для синхронизации с сервером). */
export function subscribeExtra(cb: () => void) { subs.add(cb); return () => { subs.delete(cb); }; }
/** Текущая копия данных модулей или null, если с сервера ещё ничего не получено. */
export const getExtra = () => state;
/** Заменяет копию данными с сервера (или очищает при выходе). */
export function replaceExtra(x: Extra | null) {
  state = x && { ...emptyExtra(), ...x };
  subs.forEach((s) => s());
}
export function setExtra(fn: (x: Extra) => Extra) {
  state = fn(current());
  subs.forEach((s) => s());
}
export function useExtra(): Extra {
  return useSyncExternalStore(subscribeExtra, current, current);
}

/* ---------- блок «Олимпиады и тесты» в профиле ученика ---------- */
import { Badge } from "@/components/ui";
import { fmtDate } from "./utils";
export function ResultsBlock({ studentId }: { studentId: string }) {
  const x = useExtra();
  const mine = x.results.filter((r) => r.studentId === studentId);
  const clubs = x.clubs.filter((c) => c.enrolled.includes(studentId));
  const loans = x.loans.filter((l) => l.studentId === studentId && !l.returned);
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-3">
      <div className="rounded-xl border border-line p-4 lg:col-span-2">
        <p className="mb-2 text-sm font-semibold">Тесты и олимпиады</p>
        {mine.length === 0 ? <p className="text-sm text-ink3">Результатов пока нет</p> : (
          <ul className="divide-y divide-line2">{mine.map((r) => { const z = x.quizzes.find((q) => q.id === r.quizId)!; const pct = Math.round((r.score / r.total) * 100); return (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm"><span className="flex-1">{z.title}<span className="block text-xs text-ink3">{z.kind === "olympiad" ? "Олимпиада" : "Тест"} · {fmtDate(r.date)}</span></span>
              {r.place && <Badge tone="warn">{r.place} место</Badge>}<Badge tone={pct >= 80 ? "ok" : pct >= 50 ? "warn" : "bad"}>{r.score}/{r.total} · {pct}%</Badge></li>); })}</ul>)}
      </div>
      <div className="space-y-4">
        <div className="rounded-xl border border-line p-4"><p className="mb-2 text-sm font-semibold">Кружки</p>{clubs.length ? clubs.map((c) => <p key={c.id} className="text-sm text-ink2">{c.name}</p>) : <p className="text-sm text-ink3">Не записан</p>}</div>
        <div className="rounded-xl border border-line p-4"><p className="mb-2 text-sm font-semibold">Книги на руках</p>{loans.length ? loans.map((l) => <p key={l.id} className="text-sm text-ink2">{x.books.find((b) => b.id === l.bookId)?.title}</p>) : <p className="text-sm text-ink3">Нет</p>}</div>
      </div>
    </div>
  );
}

/* ---------- блок «Поведение и достижения» в профиле ученика ---------- */
export function ConductBlock({ studentId }: { studentId: string }) {
  const x = useExtra();
  const mine = x.conduct.filter((c) => c.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date));
  const total = mine.reduce((a, c) => a + c.points, 0);
  const awards = mine.filter((c) => c.award);
  return (
    <div className="mt-6 rounded-xl border border-line p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">Поведение и достижения</p><Badge tone={total >= 0 ? "ok" : "bad"}>{total > 0 ? "+" : ""}{total} баллов</Badge>{awards.map((a) => <Badge key={a.id} tone="warn">🏅 {a.kind}</Badge>)}</div>
      {mine.length === 0 ? <p className="text-sm text-ink3">Записей нет</p> : (
        <ul className="divide-y divide-line2">{mine.slice(0, 8).map((c) => <li key={c.id} className="flex items-center gap-3 py-1.5 text-sm"><span className={`tnum w-9 font-semibold ${c.points > 0 ? "text-ok" : "text-bad"}`}>{c.points > 0 ? "+" : ""}{c.points}</span><span className="flex-1">{c.kind}{c.note && <span className="text-ink3"> · {c.note}</span>}</span><span className="text-xs text-ink3">{c.by} · {fmtDate(c.date)}</span></li>)}</ul>)}
    </div>
  );
}
