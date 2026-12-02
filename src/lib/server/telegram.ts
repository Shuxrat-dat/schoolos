/**
 * Telegram-бот для родителей (работает на сервере школы, только Node.js).
 *
 * Подключение родителя — без кодов и паролей: родитель открывает бота, нажимает одну большую кнопку
 * «Подключиться» и подтверждает отправку своего номера. Бот находит детей, у которых этот номер записан
 * в карточке ученика как телефон родителя. Если номера нет в базе — заявка уходит администратору
 * (страница «Telegram-бот» → «Подключение»), и после подтверждения бот сам пишет родителю.
 *
 * Связь с Telegram — исходящими запросами (long polling getUpdates), поэтому серверу школы не нужен
 * внешний адрес или HTTPS: достаточно доступа в интернет.
 *
 * Данные бота (кто к какому ребёнку подключён) хранятся в data/telegram.json, отдельно от базы:
 * браузерам они не передаются, кроме сводки для руководителей.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import type { DB, Notification, Student } from "../types";
import { today } from "../logic";
import { BTN, T, answer, kidLine, nowHM, type BtnKey, type Lang } from "../botText";
import { DATA_DIR, mem, mutate } from "./db";

/* ---------- хранилище бота ---------- */
export interface TgChat { chatId: number; name: string; username?: string; phone: string; studentIds: string[]; lang: Lang; linkedAt: string; lastSeen?: string }
export interface TgPending { chatId: number; name: string; username?: string; phone: string; at: string; lang: Lang }
interface TgFile { offset: number; chats: Record<string, TgChat>; pending: Record<string, TgPending>; sent: Record<string, string[]> }
interface Runtime { file: TgFile | null; saving: Promise<void>; token: string; bot: { username: string; name: string } | null; error: string; lastOk: string; running: boolean; sending: boolean }

const g = globalThis as unknown as { __sosTg?: Runtime };
const rt = (g.__sosTg ??= { file: null, saving: Promise.resolve(), token: "", bot: null, error: "", lastOk: "", running: false, sending: false });
// Путь вычисляется при обращении: модуль импортируется из db.ts (циклический импорт).
const tgFile = () => path.join(DATA_DIR, "telegram.json");

async function store(): Promise<TgFile> {
  if (rt.file) return rt.file;
  try { rt.file = JSON.parse(await fs.readFile(tgFile(), "utf8")) as TgFile; } catch { rt.file = { offset: 0, chats: {}, pending: {}, sent: {} }; }
  rt.file.sent ??= {};
  rt.file.pending ??= {};
  rt.file.chats ??= {};
  return rt.file;
}
function save() {
  rt.saving = rt.saving.then(async () => {
    if (!rt.file) return;
    const tmp = tgFile() + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(rt.file), "utf8");
    await fs.rename(tmp, tgFile());
  }).catch((e) => console.error("[telegram] не удалось сохранить:", e));
  return rt.saving;
}

/* ---------- Telegram Bot API ---------- */
/** Адрес Bot API. Переопределяется только для проверки на тестовом сервере (SCHOOLOS_TG_API). */
const API_BASE = process.env.SCHOOLOS_TG_API || "https://api.telegram.org";
async function api<T = unknown>(method: string, body: Record<string, unknown>, timeoutMs = 15000, token = rt.token): Promise<T> {
  const r = await fetch(`${API_BASE}/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs), cache: "no-store",
  });
  const j = (await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }))) as { ok: boolean; result: T; description?: string; error_code?: number };
  if (!j.ok) { const e = new Error(j.description ?? "Ошибка Telegram") as Error & { code?: number }; e.code = j.error_code ?? r.status; throw e; }
  return j.result;
}
/** Проверка токена для страницы настроек. */
export async function checkToken(token: string) {
  try { const me = await api<{ username: string; first_name: string }>("getMe", {}, 10000, token.trim()); return { ok: true as const, username: me.username, name: me.first_name }; }
  catch (e) { return { ok: false as const, error: friendlyError(e) }; }
}
function friendlyError(e: unknown) {
  const err = e as Error & { code?: number };
  if (err.code === 401 || err.code === 404) return "Неверный токен бота. Скопируйте токен заново из @BotFather.";
  if (err.code === 409) return "Этот бот уже подключён к другой программе (webhook или второй сервер).";
  if (err.name === "TimeoutError" || /fetch failed|ENOTFOUND|ECONN|network/i.test(String(err.message ?? err))) return "Нет связи с Telegram. Проверьте интернет на компьютере-сервере.";
  return String(err.message ?? err);
}

const nowStamp = () => `${today()} ${nowHM()}`;

/* ---------- клавиатуры ---------- */
const menuKb = (l: Lang) => {
  const b = BTN[l];
  return { keyboard: [[b.where, b.sched], [b.grades, b.hw], [b.pay, b.food], [b.att, b.school], [b.lang]], resize_keyboard: true, is_persistent: true };
};
const connectKb = (l: Lang) => ({ keyboard: [[{ text: BTN[l].connect, request_contact: true }]], resize_keyboard: true, is_persistent: true });

/* ---------- телефоны ---------- */
/** Сравнение номеров: последние 9 цифр (номер в Узбекистане без кода страны 998). */
export const phoneKey = (p: string) => p.replace(/\D/g, "").slice(-9);
const prettyPhone = (p: string) => { const d = p.replace(/\D/g, ""); return d.length >= 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}` : `+${d}`; };
export function studentsByPhone(db: DB, phone: string) {
  const k = phoneKey(phone);
  if (k.length < 9) return [];
  return db.students.filter((s) => s.status !== "transferred" && s.guardians.some((gd) => phoneKey(gd.phone) === k));
}
/** Отметка «подключён к Telegram» у родителя в карточке ученика (видна сотрудникам). */
async function markGuardians(studentIds: string[], phone: string, on: boolean) {
  const k = phoneKey(phone);
  await mutate((st) => st.db ? { db: { ...st.db, students: st.db.students.map((s) => (studentIds.includes(s.id) ? { ...s, guardians: s.guardians.map((gd) => (phoneKey(gd.phone) === k ? { ...gd, telegram: on } : gd)) } : s)) } } : undefined);
}

/* ---------- обработка сообщений ---------- */
interface TgUser { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string }
interface TgMessage { message_id: number; chat: { id: number; type: string }; from?: TgUser; text?: string; contact?: { phone_number: string; user_id?: number } }
interface TgUpdate { update_id: number; message?: TgMessage }

const send = (chatId: number, text: string, kb?: unknown) => api("sendMessage", { chat_id: chatId, text, reply_markup: kb, disable_web_page_preview: true }).catch((e) => console.error("[telegram] sendMessage:", friendlyError(e)));

async function handle(u: TgUpdate) {
  const msg = u.message;
  if (!msg || msg.chat.type !== "private" || !msg.from) return;
  const f = await store();
  const m = await mem();
  const db = m.st.db;
  if (!db) return;
  const key = String(msg.chat.id);
  const chat = f.chats[key];
  const lang: Lang = chat?.lang ?? f.pending[key]?.lang ?? (msg.from.language_code === "uz" ? "uz" : "ru");
  const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ") || msg.from.username || "—";

  // 1) Родитель поделился номером. Telegram ставит user_id только у собственного номера отправителя.
  if (msg.contact) {
    if (msg.contact.user_id !== msg.from.id) { await send(msg.chat.id, T[lang].ownContact, connectKb(lang)); return; }
    const phone = msg.contact.phone_number;
    const kids = studentsByPhone(db, phone);
    if (!kids.length) {
      f.pending[key] = { chatId: msg.chat.id, name, username: msg.from.username, phone, at: nowStamp(), lang };
      await save();
      await send(msg.chat.id, T[lang].notFound(prettyPhone(phone)), { remove_keyboard: true });
      return;
    }
    f.chats[key] = { chatId: msg.chat.id, name, username: msg.from.username, phone, studentIds: kids.map((s) => s.id), lang, linkedAt: nowStamp(), lastSeen: nowStamp() };
    delete f.pending[key];
    await save();
    await markGuardians(kids.map((s) => s.id), phone, true);
    await send(msg.chat.id, T[lang].linked(kids.map(kidLine).join("\n")), menuKb(lang));
    return;
  }

  const text = (msg.text ?? "").trim();
  // 2) Ещё не подключён — одна кнопка «Подключиться»
  if (!chat) {
    if (f.pending[key]) { await send(msg.chat.id, T[lang].notFound(prettyPhone(f.pending[key].phone)), { remove_keyboard: true }); return; }
    await send(msg.chat.id, T[lang].hello(db.settings.school), connectKb(lang));
    return;
  }
  chat.lastSeen = nowStamp();

  // 3) Подключён — кнопки меню
  const hit = (Object.keys(BTN.ru) as BtnKey[]).find((k) => BTN.ru[k] === text || BTN.uz[k] === text);
  if (hit === "lang") { chat.lang = chat.lang === "ru" ? "uz" : "ru"; await save(); await send(msg.chat.id, chat.lang === "ru" ? "Язык: русский ✅" : "Til: o‘zbekcha ✅", menuKb(chat.lang)); return; }
  const kids = chat.studentIds.map((id) => db.students.find((s) => s.id === id)).filter((s): s is Student => !!s && s.status !== "transferred");
  await save();
  if (!kids.length) { await send(msg.chat.id, T[chat.lang].noKids, menuKb(chat.lang)); return; }
  if (!hit || hit === "connect") { await send(msg.chat.id, `${kids.map(kidLine).join("\n")}\n\n${T[chat.lang].useButtons}`, menuKb(chat.lang)); return; }
  await send(msg.chat.id, answer(hit, chat.lang, db, m.st.extra, kids), menuKb(chat.lang));
}

/* ---------- рассылка уведомлений из очереди ---------- */
const KIND_SETTING: Record<string, string> = { Вход: "Вход / выход", Выход: "Вход / выход", "Приближается оплата": "Напоминание об оплате", "Сообщение администрации": "Сообщения администрации" };
async function deliver() {
  if (rt.sending || !rt.token || !rt.bot) return;
  rt.sending = true;
  try {
    const f = await store();
    const m = await mem();
    const db = m.st.db;
    if (!db) return;
    const T0 = today();
    const queue = db.notifications.filter((n) => n.channel === "telegram" && n.status === "pending" && n.date === T0).slice(0, 30).reverse();
    if (!queue.length) return;
    const chats = Object.values(f.chats);
    const result: Record<string, Notification["status"]> = {};
    for (const n of queue) {
      const setting = KIND_SETTING[n.kind] ?? n.kind;
      if (db.settings.notifyTypes[setting] === false) { result[n.id] = "sent"; continue; }
      const to = chats.filter((c) => c.studentIds.includes(n.studentId));
      if (!to.length) continue; // родитель ещё не подключён — уведомление остаётся в очереди
      const done = new Set(f.sent[n.id] ?? []);
      let ok = 0;
      for (const c of to) {
        if (done.has(String(c.chatId))) { ok++; continue; }
        try {
          await api("sendMessage", { chat_id: c.chatId, text: n.text, disable_web_page_preview: true });
          done.add(String(c.chatId)); ok++;
        } catch (e) {
          if ((e as { code?: number }).code === 403) delete f.chats[String(c.chatId)]; // родитель заблокировал бота
          else console.error("[telegram] уведомление:", friendlyError(e));
        }
      }
      f.sent[n.id] = [...done];
      if (ok) result[n.id] = "delivered";
      else if (to.every((c) => !f.chats[String(c.chatId)])) result[n.id] = "failed";
    }
    // Отметки об отправке нужны только за сегодня.
    const todayIds = new Set(db.notifications.filter((n) => n.date === T0).map((n) => n.id));
    for (const id of Object.keys(f.sent)) if (!todayIds.has(id)) delete f.sent[id];
    await save();
    if (Object.keys(result).length) await mutate((st) => st.db ? { db: { ...st.db, notifications: st.db.notifications.map((n) => (result[n.id] ? { ...n, status: result[n.id] } : n)) } } : undefined);
  } finally { rt.sending = false; }
}

/* ---------- главный цикл ---------- */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function loop() {
  for (;;) {
    try {
      const m = await mem();
      const st = m.st.db?.settings;
      const token = st?.tgOn ? (st.tgToken ?? "").trim() : "";
      if (!token) { rt.token = ""; rt.bot = null; rt.error = st?.tgToken ? "Бот выключен в настройках" : "Токен бота не задан"; await sleep(5000); continue; }
      if (token !== rt.token) {
        rt.bot = null;
        const me = await api<{ username: string; first_name: string }>("getMe", {}, 15000, token);
        rt.token = token;
        await api("deleteWebhook", { drop_pending_updates: false });
        rt.bot = { username: me.username, name: me.first_name };
        await api("setMyCommands", { commands: [{ command: "start", description: "Начать / Boshlash" }] }).catch(() => {});
        if (m.st.db && m.st.db.settings.tgBot !== "@" + me.username) await mutate((s) => (s.db ? { db: { ...s.db, settings: { ...s.db.settings, tgBot: "@" + me.username } } } : undefined));
      }
      const f = await store();
      const updates = await api<TgUpdate[]>("getUpdates", { offset: f.offset, timeout: 25, allowed_updates: ["message"] }, 35000);
      rt.error = ""; rt.lastOk = nowStamp();
      for (const u of updates) {
        f.offset = u.update_id + 1;
        await handle(u).catch((e) => console.error("[telegram] обработка сообщения:", e));
      }
      if (updates.length) await save();
    } catch (e) {
      rt.error = friendlyError(e);
      const code = (e as { code?: number }).code;
      if (code === 401 || code === 404) { rt.bot = null; await sleep(30000); } else await sleep(10000);
    }
  }
}

/** Запускается вместе с сервером (см. startStateTicker). */
export function startTelegram() {
  if (rt.running) return;
  rt.running = true;
  void loop();
  setInterval(() => { deliver().catch((e) => console.error("[telegram] очередь:", e)); }, 3000);
}

/* ---------- для страницы «Telegram-бот» (руководители) ---------- */
export async function botStatus() {
  const f = await store();
  const db = (await mem()).st.db;
  const name = (id: string) => { const s = db?.students.find((x) => x.id === id); return s ? `${s.last} ${s.first} (${s.classId})` : id; };
  return {
    bot: rt.bot, error: rt.error, lastOk: rt.lastOk, link: rt.bot ? `https://t.me/${rt.bot.username}` : "",
    chats: Object.values(f.chats).map((c) => ({ chatId: c.chatId, name: c.name, username: c.username, phone: prettyPhone(c.phone), children: c.studentIds.map(name), studentIds: c.studentIds, linkedAt: c.linkedAt, lastSeen: c.lastSeen })),
    pending: Object.values(f.pending).map((p) => ({ ...p, phone: prettyPhone(p.phone) })),
  };
}
/** Администратор подтверждает заявку (или меняет детей у подключённого родителя). */
export async function linkChat(chatId: number, studentIds: string[]) {
  const f = await store();
  const db = (await mem()).st.db;
  if (!db) return { error: "База не настроена" };
  const ids = studentIds.filter((id) => db.students.some((s) => s.id === id));
  if (!ids.length) return { error: "Выберите хотя бы одного ученика" };
  const key = String(chatId);
  const p = f.pending[key], c = f.chats[key];
  if (!p && !c) return { error: "Заявка не найдена" };
  const base: TgChat = c ?? { chatId, name: p!.name, username: p!.username, phone: p!.phone, studentIds: [], lang: p!.lang, linkedAt: nowStamp() };
  f.chats[key] = { ...base, studentIds: ids };
  delete f.pending[key];
  await save();
  await markGuardians(ids, base.phone, true);
  const kids = ids.map((id) => db.students.find((s) => s.id === id)).filter((s): s is Student => !!s);
  if (!c && rt.token) await send(chatId, T[base.lang].approved(kids.map(kidLine).join("\n")), menuKb(base.lang));
  return { ok: true };
}
/** Отключить родителя от бота или отклонить заявку. */
export async function unlinkChat(chatId: number) {
  const f = await store();
  const key = String(chatId);
  const c = f.chats[key];
  delete f.chats[key];
  delete f.pending[key];
  await save();
  if (c) {
    if (!Object.values(f.chats).some((x) => phoneKey(x.phone) === phoneKey(c.phone))) await markGuardians(c.studentIds, c.phone, false);
    if (rt.token) await send(chatId, T[c.lang].unlinked, { remove_keyboard: true });
  }
  return { ok: true };
}
