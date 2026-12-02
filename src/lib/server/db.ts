/**
 * Серверное хранилище SchoolOS (только Node.js).
 *
 * Вся база школы хранится в одном файле data/state.json на компьютере-сервере. Браузеры получают её после входа
 * и присылают только изменения (см. lib/sync.ts). Запись на диск — с задержкой 0,5 с и через временный файл,
 * раз в день делается копия в data/backups. Здесь же: учётные записи и сессии, права ролей на чтение и запись,
 * проведение событий терминалов Hikvision в базу и проверка связи с терминалами.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { AppUser, DB } from "../types";
import { applyOps, type Op } from "../sync";
import { applyHikEvents, rollover, today } from "../logic";
import { buildEmpty, buildSeed } from "../seed";
import { eventsAfter, isPrivateIp } from "../hik/server";
import { nowHM } from "../utils";
import { startTelegram } from "./telegram";

export const DATA_DIR = process.env.SCHOOLOS_DATA_DIR || path.join(process.cwd(), "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const SESS_FILE = path.join(DATA_DIR, "sessions.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const KEEP_BACKUPS = 60;
export const SESSION_COOKIE = "sos_session";
const SESSION_HOURS = 12;

type Extra = Record<string, unknown>;
export interface Stored { version: number; mode: "empty" | "demo" | null; db: DB | null; extra: Extra | null }
interface Session { userId: string; exp: number }
interface Mem { st: Stored; sessions: Record<string, Session>; timer: ReturnType<typeof setTimeout> | null; writing: Promise<void> }

const g = globalThis as unknown as { __sosMem?: Promise<Mem>; __sosTicker?: boolean };

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fs.readFile(file, "utf8")) as T; } catch { return fallback; }
}
async function load(): Promise<Mem> {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const st = await readJson<Stored>(STATE_FILE, { version: 0, mode: null, db: null, extra: null });
  const sessions = await readJson<Record<string, Session>>(SESS_FILE, {});
  return { st, sessions, timer: null, writing: Promise.resolve() };
}
export const mem = () => (g.__sosMem ??= load());

/** Атомарная запись: сначала во временный файл, затем переименование — файл базы не бывает «наполовину записан». */
async function writeAtomic(file: string, data: string) {
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, data, "utf8");
  await fs.rename(tmp, file);
}
async function backupIfNeeded(m: Mem) {
  const name = `state-${today()}.json`;
  const target = path.join(BACKUP_DIR, name);
  try { await fs.access(target); return; } catch { /* копии за сегодня ещё нет */ }
  await fs.copyFile(STATE_FILE, target).catch(() => {});
  const list = (await fs.readdir(BACKUP_DIR)).filter((f) => /^state-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  for (const old of list.slice(0, Math.max(0, list.length - KEEP_BACKUPS))) await fs.unlink(path.join(BACKUP_DIR, old)).catch(() => {});
  void m;
}
function schedulePersist(m: Mem) {
  if (m.timer) return;
  m.timer = setTimeout(() => {
    m.timer = null;
    m.writing = m.writing.then(async () => {
      await writeAtomic(STATE_FILE, JSON.stringify(m.st));
      await backupIfNeeded(m);
    }).catch((e) => console.error("[schoolos] не удалось сохранить базу:", e));
  }, 500);
}
const persistSessions = (m: Mem) => writeAtomic(SESS_FILE, JSON.stringify(m.sessions)).catch(() => {});

/** Изменяет базу и увеличивает номер версии — по нему браузеры узнают, что пора обновиться. */
export async function mutate(fn: (st: Stored) => Partial<Stored> | void) {
  const m = await mem();
  const patch = fn(m.st);
  if (patch) m.st = { ...m.st, ...patch };
  m.st = { ...m.st, version: m.st.version + 1 };
  schedulePersist(m);
  return m.st.version;
}

/* ---------- пароли ---------- */
/** PBKDF2-SHA256, 120 000 итераций, 32 байта — совместимо с паролями, заданными в прежних версиях. */
export const hashPassword = (password: string, salt: string) => crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
export function passwordProblem(pw: string) {
  if (pw.length < 8) return "Пароль должен быть не короче 8 символов";
  if (!/[A-Za-zА-Яа-яЁё]/.test(pw) || !/\d/.test(pw)) return "Пароль должен содержать буквы и цифры";
  return null;
}
function checkPassword(u: AppUser, pw: string) {
  if (!u.salt || !u.passwordHash) return false;
  const a = Buffer.from(hashPassword(pw, u.salt), "hex"), b = Buffer.from(u.passwordHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const newSecret = () => ({ salt: crypto.randomBytes(16).toString("hex") });

/** Учётная запись без секретов — то, что видит браузер. */
export function publicUser(u: AppUser): AppUser {
  const { salt: _s, passwordHash: _h, ...rest } = u; void _s; void _h;
  return { ...rest, hasPassword: !!u.passwordHash };
}

/* ---------- сессии ---------- */
function cookieValue(req: Request, name: string) {
  const c = req.headers.get("cookie") ?? "";
  for (const part of c.split(";")) { const [k, ...v] = part.trim().split("="); if (k === name) return decodeURIComponent(v.join("=")); }
  return "";
}
export async function userFromRequest(req: Request): Promise<AppUser | null> {
  const m = await mem();
  const token = cookieValue(req, SESSION_COOKIE);
  const s = token ? m.sessions[token] : undefined;
  if (!s || s.exp < Date.now()) return null;
  const u = m.st.db?.users.find((x) => x.id === s.userId);
  return u && u.status === "active" && u.passwordHash ? u : null;
}
/** Для служебных API: пользователь с одной из ролей, иначе готовый ответ 401/403. */
export async function requireRole(req: Request, roles?: string[]): Promise<AppUser | Response> {
  const u = await userFromRequest(req);
  if (!u) return Response.json({ error: "Требуется вход в систему" }, { status: 401 });
  if (roles && !roles.includes(u.role)) return Response.json({ error: "Недостаточно прав" }, { status: 403 });
  return u;
}
export const STAFF_ROLES = ["superadmin", "director", "deputy", "admin", "accountant", "teacher", "security", "kitchen"];
export const GATE_ADMIN_ROLES = ["superadmin", "director", "admin"];
async function newSession(userId: string) {
  const m = await mem();
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  for (const [k, v] of Object.entries(m.sessions)) if (v.exp < now) delete m.sessions[k];
  m.sessions[token] = { userId, exp: now + SESSION_HOURS * 3600e3 };
  await persistSessions(m);
  return token;
}
export async function dropSession(req: Request) {
  const m = await mem();
  const token = cookieValue(req, SESSION_COOKIE);
  if (token && m.sessions[token]) { delete m.sessions[token]; await persistSessions(m); }
}
/** Закрывает все сессии пользователя (смена пароля администратором, блокировка). */
async function dropUserSessions(userId: string, keep?: string) {
  const m = await mem();
  for (const [k, v] of Object.entries(m.sessions)) if (v.userId === userId && k !== keep) delete m.sessions[k];
  await persistSessions(m);
}
export const sessionCookie = (token: string) => `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}`;
export const clearCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/* ---------- вход, первичная настройка, пароли ---------- */
const attempts = new Map<string, { n: number; until: number }>();
export async function login(email: string, password: string, ip: string): Promise<{ token?: string; user?: AppUser; error?: string }> {
  // Блокировка по учётной записи: адрес клиента в сети без прокси легко подделать заголовком.
  const key = email.trim().toLowerCase();
  void ip;
  const a = attempts.get(key) ?? { n: 0, until: 0 };
  if (a.until > Date.now()) return { error: `Слишком много попыток. Повторите через ${Math.ceil((a.until - Date.now()) / 60000)} мин.` };
  const m = await mem();
  const u = m.st.db?.users.find((x) => x.email.trim().toLowerCase() === email.trim().toLowerCase());
  if (!u || !checkPassword(u, password)) {
    a.n++;
    if (a.n >= 5) { a.n = 0; a.until = Date.now() + 5 * 60000; }
    attempts.set(key, a);
    return { error: a.until > Date.now() ? "Вход заблокирован на 5 минут" : "Неверный e-mail или пароль" };
  }
  if (u.status !== "active") return { error: "Учётная запись заблокирована. Обратитесь к администратору" };
  attempts.delete(key);
  await mutate((st) => ({ db: st.db && { ...st.db, users: st.db.users.map((x) => (x.id === u.id ? { ...x, lastLogin: `${today()} ${nowHM()}` } : x)) } }));
  return { token: await newSession(u.id), user: publicUser(u) };
}

export async function needsSetup() {
  const m = await mem();
  return !m.st.db || !m.st.db.users.some((u) => u.passwordHash);
}
/** Первый запуск: создаёт базу (чистую или с демо-данными для обучения) и главного администратора. */
export async function setup(p: { school: string; name: string; email: string; password: string; mode: "empty" | "demo" }) {
  if (!(await needsSetup())) return { error: "Система уже настроена" };
  const bad = !p.school.trim() ? "Укажите название школы" : !p.name.trim() ? "Укажите ФИО администратора" : !/^\S+@\S+\.\S+$/.test(p.email) ? "Некорректный e-mail" : passwordProblem(p.password);
  if (bad) return { error: bad };
  let db = p.mode === "demo" ? buildSeed() : buildEmpty(p.school.trim());
  // Демо-учётные записи создаются без паролей: войти в них можно только после того, как администратор задаст пароль.
  db = { ...db, settings: { ...db.settings, school: p.school.trim() }, users: db.users.map((u) => { const { salt: _s, passwordHash: _h, ...r } = u; void _s; void _h; return r; }) };
  const { salt } = newSecret();
  const admin: AppUser = { id: "U-admin", name: p.name.trim(), email: p.email.trim().toLowerCase(), role: "superadmin", status: "active", lastLogin: `${today()} ${nowHM()}`, salt, passwordHash: hashPassword(p.password, salt) };
  db = { ...db, users: [admin, ...db.users.filter((u) => u.id !== admin.id)] };
  await mutate(() => ({ db: rollover(db), extra: null, mode: p.mode }));
  return { token: await newSession(admin.id), user: publicUser(admin) };
}

/** Смена пароля: свой — с проверкой текущего; чужой — только главный администратор или директор (временный пароль). */
export async function setPassword(actor: AppUser, p: { userId?: string; password: string; current?: string; mustChange?: boolean }, req: Request) {
  const bad = passwordProblem(p.password);
  if (bad) return { error: bad };
  const m = await mem();
  const targetId = p.userId ?? actor.id;
  const target = m.st.db?.users.find((u) => u.id === targetId);
  if (!target) return { error: "Пользователь не найден" };
  const self = targetId === actor.id;
  if (self) { if (!checkPassword(target, p.current ?? "")) return { error: "Текущий пароль указан неверно" }; }
  else if (!["superadmin", "director"].includes(actor.role)) return { error: "Недостаточно прав" };
  if (!self && target.role === "superadmin" && actor.role !== "superadmin") return { error: "Пароль главного администратора меняет только он сам" };
  const { salt } = newSecret();
  const passwordHash = hashPassword(p.password, salt);
  await mutate((st) => ({ db: st.db && { ...st.db, users: st.db.users.map((u) => (u.id === targetId ? { ...u, salt, passwordHash, mustChangePassword: self ? false : p.mustChange ?? true } : u)) } }));
  await dropUserSessions(targetId, self ? cookieValue(req, SESSION_COOKIE) : undefined);
  return { ok: true };
}

/* ---------- чтение и запись данных с учётом роли ---------- */
const FAMILY = new Set(["parent", "student"]);
const SALARY_ROLES = new Set(["superadmin", "director", "accountant"]);

/** Что пользователю можно видеть. Родитель и ученик получают только данные своих детей. */
export function viewFor(u: AppUser, st: Stored): { db: DB | null; extra: Extra | null } {
  if (!st.db) return { db: null, extra: st.extra };
  let db: DB = { ...st.db, users: st.db.users.map(publicUser) };
  let extra = st.extra;
  if (!["superadmin", "director"].includes(u.role)) {
    // Ключи Telegram/SMS/Gemini видят только руководители.
    db = { ...db, settings: { ...db.settings, tgToken: db.settings.tgToken ? "••••" : "", smsKey: db.settings.smsKey ? "••••" : "", geminiKey: db.settings.geminiKey ? "••••" : "" } };
  }
  if (!SALARY_ROLES.has(u.role)) {
    db = { ...db, staff: db.staff.map((s) => ({ ...s, salary: 0 })) };
    if (extra) extra = { ...extra, adj: {}, timesheet: {} };
  }
  if (FAMILY.has(u.role)) {
    const kids = new Set(u.studentIds ?? []);
    const mine = <T extends { studentId: string }>(a: T[]) => a.filter((x) => kids.has(x.studentId));
    db = {
      ...db, students: db.students.filter((s) => kids.has(s.id)), txns: mine(db.txns), events: mine(db.events), notifications: mine(db.notifications),
      users: db.users.filter((x) => x.id === u.id), staff: [], attLog: [],
      att: Object.fromEntries(Object.entries(db.att).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([sid]) => kids.has(sid)))])),
      grades: Object.fromEntries(Object.entries(db.grades).filter(([k]) => [...kids].some((id) => k.includes(`|${id}|`)))),
    };
    if (extra) {
      const pick = (k: string) => (extra![k] as { studentId: string }[] | undefined ?? []).filter((x) => kids.has(x.studentId));
      const keys = (k: string) => Object.fromEntries(Object.entries((extra![k] as Extra | undefined) ?? {}).filter(([id]) => kids.has(id)));
      extra = { ...extra, results: pick("results"), loans: pick("loans"), conduct: pick("conduct"), pickups: pick("pickups"), docs: keys("docs"), trusted: keys("trusted"),
        handoffs: pick("handoffs"), leads: [], requests: [], orders: [], teacherTasks: {}, adj: {}, timesheet: {} };
    }
  }
  return { db, extra };
}

/** Применяет изменения от браузера с проверкой прав. Возвращает новую версию базы. */
export async function applyClientOps(u: AppUser, target: "db" | "extra", ops: Op[]) {
  const m = await mem();
  if (!m.st.db || (target === "extra" && !m.st.extra)) return m.st.version;
  if (FAMILY.has(u.role)) ops = familyOps(u, target, ops, m.st);
  if (target === "db") {
    ops = ops.map((op) => {
      if (op.k !== "users") return op;
      if (!["superadmin", "director"].includes(u.role) || op.t !== "arr") return null;
      // Секреты паролей хранятся только на сервере: браузер их не видит и не может изменить.
      const cur = new Map(m.st.db!.users.map((x) => [x.id, x]));
      return { ...op, up: op.up.map((x) => { const prev = cur.get(x.id); const { hasPassword: _h, ...r } = x as AppUser; void _h; return prev ? { ...r, salt: prev.salt, passwordHash: prev.passwordHash } : { ...r, salt: undefined, passwordHash: undefined }; }), del: op.del.filter((id) => id !== u.id) };
    }).filter(Boolean) as Op[];
    if (!SALARY_ROLES.has(u.role)) ops = ops.filter((op) => op.k !== "staff");
  } else if (!SALARY_ROLES.has(u.role)) ops = ops.filter((op) => op.k !== "adj" && op.k !== "timesheet");
  if (!ops.length) return m.st.version;
  const blocked = target === "db" ? ops.flatMap((op) => (op.k === "users" && op.t === "arr" ? op.up.filter((x) => (x as AppUser).status === "blocked").map((x) => x.id) : [])) : [];
  const v = await mutate((st) => (target === "db" ? { db: applyOps(st.db as unknown as Record<string, unknown>, ops) as unknown as DB } : { extra: applyOps(st.extra ?? {}, ops) }));
  for (const id of blocked) await dropUserSessions(id);
  return v;
}

/** Родитель и ученик могут менять только: «отдавать только доверенному лицу» у своих детей, коды выхода и доверенных лиц. */
function familyOps(u: AppUser, target: "db" | "extra", ops: Op[], st: Stored): Op[] {
  if (u.role !== "parent") return [];
  const kids = new Set(u.studentIds ?? []);
  if (target === "db") {
    return ops.flatMap((op): Op[] => {
      if (op.k !== "students" || op.t !== "arr") return [];
      const up = op.up.filter((x) => kids.has(x.id)).map((x) => { const cur = st.db!.students.find((s) => s.id === x.id)!; return { ...cur, pickupOnly: (x as { pickupOnly?: boolean }).pickupOnly }; });
      return up.length ? [{ ...op, up, del: [] }] : [];
    });
  }
  return ops.flatMap((op): Op[] => {
    if (op.k === "pickups" && op.t === "arr") { const up = op.up.filter((x) => kids.has((x as unknown as { studentId: string }).studentId)); return up.length ? [{ ...op, up, del: [] }] : []; }
    if (op.k === "trusted" && op.t === "obj") { const set = Object.fromEntries(Object.entries(op.set).filter(([id]) => kids.has(id))); return Object.keys(set).length ? [{ ...op, set, del: [] }] : []; }
    return [];
  });
}

/** Первичное заполнение данных модулей браузером (сразу после настройки, когда на сервере их ещё нет). */
export async function initExtra(u: AppUser, extra: Extra) {
  if (!["superadmin", "director", "admin"].includes(u.role)) return;
  const m = await mem();
  if (m.st.extra) return;
  await mutate(() => ({ extra }));
}

/** Школа для экрана входа (без данных). */
export async function schoolName() { return (await mem()).st.db?.settings.school ?? ""; }

/* ---------- резервные копии ---------- */
/** Полная копия базы для скачивания (только руководители). Хэши паролей остаются в копии — храните её как документ. */
export async function exportBackup() {
  const m = await mem();
  return { format: "schoolos-backup", version: 2, created: new Date().toISOString(), mode: m.st.mode, db: m.st.db, extra: m.st.extra };
}
/**
 * Восстановление из копии. Пароли пользователей, которых нет в копии (или копия сделана без паролей), сохраняются текущие;
 * восстанавливающий администратор остаётся в системе, чтобы не потерять доступ.
 */
export async function restoreBackup(actor: AppUser, p: { db?: DB; extra?: Extra | null }) {
  if (!p.db || !Array.isArray(p.db.students) || !Array.isArray(p.db.users)) return { error: "Файл не похож на резервную копию SchoolOS" };
  const m = await mem();
  const cur = new Map((m.st.db?.users ?? []).map((u) => [u.id, u]));
  let users = p.db.users.map((u) => { const { hasPassword: _h, ...r } = u; void _h; const c = cur.get(u.id); return u.passwordHash ? r : { ...r, salt: c?.salt, passwordHash: c?.passwordHash }; });
  if (!users.some((u) => u.id === actor.id)) users = [cur.get(actor.id)!, ...users];
  await mutate(() => ({ db: rollover({ ...p.db!, users }), extra: p.extra ?? m.st.extra }));
  return { ok: true };
}

/* ---------- фоновые задачи: смена дня, события терминалов, связь с терминалами ---------- */
async function tickHik() {
  const m = await mem();
  const db = m.st.db;
  if (!db) return;
  if (db.day !== today()) {
    // Новый день: дневные показатели обнуляются, неиспользованные коды выхода прошлых дней недействительны.
    await mutate((st) => ({ db: st.db && rollover(st.db), extra: st.extra && { ...st.extra, day: today(), pickups: [] } }));
  }
  const cur = m.st.db!;
  let cursor = cur.hikCursor ?? 0;
  let r = await eventsAfter(cursor, 500);
  if (r.queue !== cur.hikQueue && cursor) { cursor = 0; r = await eventsAfter(0, 500); }
  const next = r.events.length ? r.events[r.events.length - 1].seq : r.last;
  if (!r.events.length && next === cursor && r.queue === cur.hikQueue) return;
  await mutate((st) => ({ db: st.db && applyHikEvents(st.db, r.events, next, undefined, r.queue) }));
}
async function tickPing() {
  const m = await mem();
  const gates = m.st.db?.gates.filter((x) => x.ip && isPrivateIp(x.ip)) ?? [];
  for (const gt of gates) {
    let ok = false;
    try { await fetch(`http://${gt.ip}/ISAPI/System/deviceInfo`, { signal: AbortSignal.timeout(2500), cache: "no-store" }); ok = true; } catch { ok = false; }
    const now = m.st.db?.gates.find((x) => x.id === gt.id);
    if (now && (now.online !== ok || ok)) await mutate((st) => ({ db: st.db && { ...st.db, gates: st.db.gates.map((x) => (x.id === gt.id ? { ...x, online: ok, lastPing: ok ? nowHM() : x.lastPing } : x)) } }));
  }
}
/** Запускается один раз при старте сервера (см. instrumentation.ts). */
export function startStateTicker() {
  if (g.__sosTicker) return;
  g.__sosTicker = true;
  setInterval(() => { tickHik().catch((e) => console.error("[schoolos] события терминалов:", e)); }, 3000);
  setInterval(() => { tickPing().catch(() => {}); }, 30000);
  startTelegram();
}
