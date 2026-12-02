import {
  LayoutDashboard, GraduationCap, Users, UserSquare2, School, BookOpen, ScanLine, ListChecks, CalendarCheck, Clock3, CalendarDays, NotebookPen,
  Star, ClipboardList, Wallet, AlertCircle, ArrowLeftRight, BadgePercent, UtensilsCrossed, Briefcase, DoorOpen, Send, MessageSquareText, Megaphone,
  BarChart3, LineChart, Settings, ShieldCheck, ShieldAlert, UserCheck, Trophy, Library, Puzzle, Banknote, Wrench, ShoppingCart, TrendingUp, UserPlus, Medal, Smartphone, type LucideIcon,
} from "lucide-react";
import type { Role, Lang } from "./types";

export interface NavItem { href: string; ru: string; icon: LucideIcon }
export interface NavSection { ru: string; icon: LucideIcon; items: NavItem[] }

/** Главное меню: разделы по смыслу работы школы. Порядок пунктов внутри — от частых к редким. */
export const NAV: NavSection[] = [
  { ru: "Главная", icon: LayoutDashboard, items: [{ href: "/", ru: "Главная", icon: LayoutDashboard }] },
  { ru: "Люди", icon: Users, items: [
    { href: "/students", ru: "Ученики", icon: GraduationCap }, { href: "/parents", ru: "Родители", icon: Users }, { href: "/teachers", ru: "Учителя", icon: UserSquare2 },
    { href: "/staff", ru: "Сотрудники", icon: Briefcase }, { href: "/admissions", ru: "Приём учеников", icon: UserPlus } ] },
  { ru: "Учёба", icon: BookOpen, items: [
    { href: "/schedule", ru: "Расписание", icon: CalendarDays }, { href: "/lessons", ru: "Уроки", icon: NotebookPen }, { href: "/grades", ru: "Оценки", icon: Star },
    { href: "/homework", ru: "Домашние задания", icon: ClipboardList }, { href: "/attendance", ru: "Посещаемость", icon: CalendarCheck },
    { href: "/classes", ru: "Классы и группы", icon: School }, { href: "/subjects", ru: "Предметы", icon: BookOpen } ] },
  { ru: "Развитие", icon: Trophy, items: [
    { href: "/behavior", ru: "Поведение и достижения", icon: Medal }, { href: "/tests", ru: "Тесты и олимпиады", icon: Trophy }, { href: "/early-warning", ru: "Раннее предупреждение", icon: ShieldAlert },
    { href: "/clubs", ru: "Кружки и секции", icon: Puzzle }, { href: "/library", ru: "Библиотека", icon: Library } ] },
  { ru: "Безопасность", icon: ScanLine, items: [
    { href: "/turnstiles", ru: "Турникеты", icon: ScanLine }, { href: "/access-log", ru: "Журнал проходов", icon: ListChecks },
    { href: "/pickup", ru: "Безопасный выход", icon: UserCheck }, { href: "/late-absence", ru: "Опоздания и отсутствия", icon: Clock3 } ] },
  { ru: "Финансы", icon: Wallet, items: [
    { href: "/payments", ru: "Оплата обучения", icon: Wallet }, { href: "/debts", ru: "Задолженности", icon: AlertCircle }, { href: "/transactions", ru: "Транзакции", icon: ArrowLeftRight },
    { href: "/discounts", ru: "Скидки и льготы", icon: BadgePercent }, { href: "/payroll", ru: "Зарплата и кадры", icon: Banknote } ] },
  { ru: "Хозяйство", icon: UtensilsCrossed, items: [
    { href: "/kitchen", ru: "Кухня и питание", icon: UtensilsCrossed }, { href: "/procurement", ru: "Склад и закупки", icon: ShoppingCart },
    { href: "/rooms", ru: "Кабинеты", icon: DoorOpen }, { href: "/requests", ru: "Заявки и ремонт", icon: Wrench } ] },
  { ru: "Связь с родителями", icon: Send, items: [
    { href: "/telegram", ru: "Telegram-бот", icon: Send }, { href: "/broadcasts", ru: "Рассылки", icon: Megaphone }, { href: "/sms", ru: "SMS-уведомления", icon: MessageSquareText },
    { href: "/parent-app", ru: "Кабинет родителя", icon: Smartphone }, { href: "/student-app", ru: "Кабинет ученика", icon: GraduationCap } ] },
  { ru: "Отчёты", icon: BarChart3, items: [
    { href: "/reports", ru: "Отчёты", icon: BarChart3 }, { href: "/statistics", ru: "Статистика", icon: LineChart }, { href: "/forecast", ru: "Прогноз директора", icon: TrendingUp } ] },
  { ru: "Система", icon: Settings, items: [{ href: "/settings", ru: "Настройки", icon: Settings }, { href: "/users", ru: "Пользователи и роли", icon: ShieldCheck }] },
];
export const ALL_ITEMS = NAV.flatMap((s) => s.items);

export const ROLES: { id: Role; ru: string; home: string; hint: string }[] = [
  { id: "superadmin", ru: "Главный администратор", home: "/", hint: "Полный доступ, управление тенантами" },
  { id: "director", ru: "Директор", home: "/", hint: "Все разделы, кроме системных ролей" },
  { id: "deputy", ru: "Завуч", home: "/", hint: "Учебный процесс: расписание, классы, оценки, учителя" },
  { id: "admin", ru: "Администратор", home: "/", hint: "Учёба, контроль, коммуникации" },
  { id: "accountant", ru: "Бухгалтер", home: "/payments", hint: "Финансы и отчёты" },
  { id: "teacher", ru: "Учитель", home: "/", hint: "Свои классы, уроки, посещаемость" },
  { id: "security", ru: "Охрана", home: "/turnstiles", hint: "Турникеты и проходы" },
  { id: "kitchen", ru: "Кухня", home: "/kitchen", hint: "Только питание" },
  { id: "parent", ru: "Родитель", home: "/", hint: "Только собственный ребёнок" },
  { id: "student", ru: "Ученик", home: "/student-app", hint: "Своё расписание, оценки и задания" },
];

const ALL = ALL_ITEMS.map((i) => i.href);
export const ACCESS: Record<Role, string[]> = {
  superadmin: ALL,
  director: ALL.filter((h) => h !== "/users"),
  admin: ALL.filter((h) => !["/transactions", "/discounts", "/users", "/settings", "/payroll"].includes(h)),
  deputy: ["/", "/students", "/parents", "/teachers", "/classes", "/subjects", "/library", "/clubs", "/admissions", "/access-log", "/pickup", "/attendance", "/late-absence", "/schedule", "/lessons", "/grades", "/homework", "/early-warning", "/tests", "/behavior", "/broadcasts", "/reports", "/statistics", "/assistant"],
  accountant: ["/", "/students", "/parents", "/payments", "/debts", "/transactions", "/discounts", "/payroll", "/forecast", "/reports", "/statistics"],
  teacher: ["/", "/students", "/classes", "/subjects", "/library", "/clubs", "/attendance", "/late-absence", "/schedule", "/lessons", "/grades", "/homework", "/early-warning", "/tests", "/behavior", "/assistant"],
  security: ["/turnstiles", "/pickup", "/access-log", "/late-absence"],
  kitchen: ["/kitchen", "/procurement"],
  student: ["/student-app"],
  parent: ["/", "/parent-app", "/pickup", "/schedule", "/grades", "/homework", "/telegram", "/assistant"],
};
/* ---------- Область видимости текущего пользователя ----------
   Устанавливается хранилищем при входе: родитель видит только своих детей, учитель — свои классы. */
let scope: { childIds: string[]; teacherId?: string } = { childIds: [] };
export function setSessionScope(s: { childIds: string[]; teacherId?: string }) { scope = s; }
export const myChildIds = () => scope.childIds;
export const myChildId = () => scope.childIds[0] ?? "";
export const myTeacherId = () => scope.teacherId ?? "";
export function canAccess(role: Role, path: string) {
  const base = "/" + (path.split("/")[1] ?? "");
  if (role === "parent" && path.startsWith("/students/")) return scope.childIds.includes(path.split("/")[2] ?? "");
  return ACCESS[role].includes(base);
}

const UZ: Record<string, string> = {
  Люди: "Odamlar", Учёба: "O‘qish", Развитие: "Rivojlanish", Безопасность: "Xavfsizlik", Хозяйство: "Xo‘jalik", "Связь с родителями": "Ota-onalar bilan aloqa", "Безопасный выход": "Xavfsiz chiqish", "Кабинет родителя": "Ota-ona kabineti", "Кабинет ученика": "O‘quvchi kabineti", "Приём учеников": "O‘quvchilarni qabul qilish", "Поведение и достижения": "Xulq va yutuqlar",
  ОБЗОР: "UMUMIY KO‘RINISH", УПРАВЛЕНИЕ: "BOSHQARUV", КОНТРОЛЬ: "NAZORAT", ОБУЧЕНИЕ: "TA’LIM", ФИНАНСЫ: "MOLIYA", ИНФРАСТРУКТУРА: "INFRATUZILMA", КОММУНИКАЦИИ: "ALOQA", АНАЛИТИКА: "TAHLIL", СИСТЕМА: "TIZIM",
  "ИИ-ПОМОЩНИКИ": "AI YORDAMCHILAR", Библиотека: "Kutubxona", "Кружки и секции": "To‘garaklar", "Раннее предупреждение": "Erta ogohlantirish", "Тесты и олимпиады": "Testlar va olimpiadalar", "Зарплата и кадры": "Ish haqi va kadrlar", "Склад и закупки": "Ombor va xaridlar", "Заявки и ремонт": "Arizalar va ta’mirlash", "Прогноз директора": "Direktor prognozi", Помощник: "Yordamchi",
  Главная: "Bosh sahifa", Ученики: "O‘quvchilar", Родители: "Ota-onalar", Учителя: "O‘qituvchilar", "Классы и группы": "Sinflar va guruhlar", Предметы: "Fanlar",
  Турникеты: "Turniketlar", "Журнал проходов": "Kirish-chiqish jurnali", Посещаемость: "Davomat", "Опоздания и отсутствия": "Kechikish va yo‘qlik",
  Расписание: "Dars jadvali", Уроки: "Darslar", Оценки: "Baholar", "Домашние задания": "Uy vazifalari", "Оплата обучения": "O‘qish to‘lovi", Задолженности: "Qarzdorliklar",
  Транзакции: "Tranzaksiyalar", "Скидки и льготы": "Chegirmalar", "Кухня и питание": "Oshxona va ovqatlanish", Сотрудники: "Xodimlar", Кабинеты: "Xonalar",
  "Telegram-бот": "Telegram-bot", "SMS-уведомления": "SMS-xabarnomalar", Рассылки: "Xabarnomalar", Отчёты: "Hisobotlar", Статистика: "Statistika", Настройки: "Sozlamalar",
  "Пользователи и роли": "Foydalanuvchilar va rollar", "Всего учеников": "Jami o‘quvchilar", "Сегодня пришли": "Bugun kelganlar", Отсутствуют: "Yo‘qlar", Учителей: "O‘qituvchilar",
  "Оплата за текущий месяц": "Joriy oy to‘lovi", Задолженность: "Qarzdorlik", Поиск: "Qidirish", Добавить: "Qo‘shish", Сохранить: "Saqlash", Отмена: "Bekor qilish", Удалить: "O‘chirish",
  Редактировать: "Tahrirlash", Экспорт: "Eksport", Статус: "Holat", Класс: "Sinf", Все: "Hammasi", "Ручная регистрация прохода": "O‘tishni qo‘lda ro‘yxatga olish", "Сформировать план кухни": "Oshxona rejasini tuzish",
  Сегодня: "Bugun", Завтра: "Ertaga", Неделя: "Hafta", Месяц: "Oy", День: "Kun", Роль: "Rol", Уведомления: "Bildirishnomalar", Профиль: "Profil", Выйти: "Chiqish",
  "Последние проходы через турникет": "Turniketdan so‘nggi o‘tishlar", "Последние платежи": "So‘nggi to‘lovlar", "Ученики с задолженностью": "Qarzdor o‘quvchilar",
  "Сегодняшнее расписание": "Bugungi dars jadvali", "Статистика кухни": "Oshxona statistikasi", "Посещаемость за последние 7 дней": "So‘nggi 7 kun davomati",
  "Поступления денежных средств": "Pul tushumlari", "Динамика количества учеников": "O‘quvchilar soni dinamikasi", "Посещаемость по классам": "Sinflar bo‘yicha davomat",
  "Последние уведомления родителям": "Ota-onalarga so‘nggi xabarlar", "Сейчас в школе": "Hozir maktabda", "Сегодня вошли": "Bugun kirdi", "Сегодня вышли": "Bugun chiqdi",
};
export const tr = (lang: Lang, s: string) => (lang === "uz" ? UZ[s] ?? s : s);
