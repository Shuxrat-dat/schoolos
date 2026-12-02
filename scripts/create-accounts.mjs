/**
 * Первичная настройка школы и учётные записи по ролям (выполняется один раз на сервере школы).
 *
 *   node scripts/create-accounts.mjs --school "SDM" --domain sdm.uz
 *
 * Параметры (все необязательны):
 *   --school   название школы (по умолчанию «Школа»)
 *   --domain   домен для логинов: admin@<домен>, director@<домен>… (по умолчанию school.local)
 *   --base     адрес сервера (по умолчанию http://127.0.0.1:3000)
 *   --out      куда записать логины и пароли (по умолчанию ДОСТУПЫ.txt в папке проекта)
 *
 * Создаёт чистую базу, главного администратора и по одной учётной записи на роль: директор, завуч, учитель,
 * родитель, охрана, кухня. Пароли случайные и записываются только в файл. У всех, кроме администратора,
 * пароль временный: при первом входе система попросит задать свой. Если школа уже настроена — ничего не меняет.
 * Файл с паролями не попадает в Git (см. .gitignore).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name, def) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const SCHOOL = arg("school", "Школа");
const DOMAIN = arg("domain", "school.local");
const BASE = arg("base", "http://127.0.0.1:3000");
const OUT = arg("out", path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "ДОСТУПЫ.txt"));

const pw = () => { const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", d = "23456789"; let s = ""; for (let i = 0; i < 8; i++) s += a[crypto.randomInt(a.length)]; for (let i = 0; i < 3; i++) s += d[crypto.randomInt(d.length)]; return s; };
const today = new Date().toISOString().slice(0, 10);

let cookie = "";
async function call(p, body) {
  const r = await fetch(BASE + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${p} → ${r.status} ${t}`);
  return j;
}

const st = await call("/api/auth/status");
if (!st.setup) { console.log("Система уже настроена — скрипт ничего не меняет."); process.exit(0); }

const accounts = [
  { id: "U-admin", role: "superadmin", ru: "Главный администратор", name: `Администратор ${SCHOOL}`, email: `admin@${DOMAIN}` },
  { id: "U-director", role: "director", ru: "Директор", name: `Директор ${SCHOOL}`, email: `director@${DOMAIN}` },
  { id: "U-zavuch", role: "deputy", ru: "Завуч", name: `Завуч ${SCHOOL}`, email: `zavuch@${DOMAIN}` },
  { id: "U-teacher", role: "teacher", ru: "Учитель", name: `Учитель ${SCHOOL}`, email: `teacher@${DOMAIN}`, teacherId: "T-1" },
  { id: "U-parent", role: "parent", ru: "Родитель", name: `Родитель ${SCHOOL}`, email: `parent@${DOMAIN}`, studentIds: [] },
  { id: "U-security", role: "security", ru: "Охрана", name: `Охрана ${SCHOOL}`, email: `security@${DOMAIN}` },
  { id: "U-kitchen", role: "kitchen", ru: "Кухня", name: `Кухня ${SCHOOL}`, email: `kitchen@${DOMAIN}` },
];
for (const a of accounts) a.password = pw();

const [admin, ...rest] = accounts;
await call("/api/auth/setup", { school: SCHOOL, name: admin.name, email: admin.email, password: admin.password, mode: "empty" });

const teacher = { id: "T-1", name: `Учитель ${SCHOOL}`, subjects: [], phone: "", email: `teacher@${DOMAIN}`, status: "active", hired: today, education: "", rate: 0 };
const users = rest.map(({ password: _p, ru: _r, ...u }) => ({ ...u, status: "active", lastLogin: "—" }));
await call("/api/state", { target: "db", ops: [{ k: "teachers", t: "arr", up: [teacher], del: [] }, { k: "users", t: "arr", up: users, del: [] }] });
for (const a of rest) await call("/api/auth/password", { userId: a.id, password: a.password, mustChange: true });

// Проверка: каждый может войти.
const check = [];
for (const a of accounts) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: a.email, password: a.password }) });
  const j = await r.json();
  check.push(`${a.email}: ${r.status === 200 ? "вход OK" : "ОШИБКА " + JSON.stringify(j)}${j.user?.mustChangePassword ? " (сменит пароль при входе)" : ""}`);
}

const lines = [
  `SchoolOS — школа «${SCHOOL}». Учётные записи (созданы ${new Date().toLocaleString("ru-RU")})`,
  "Адрес в сети школы: http://<IP сервера>:3000   на этом компьютере: http://localhost:3000",
  "",
  ...accounts.map((a) => `${a.ru.padEnd(22)} логин: ${a.email.padEnd(24)} пароль: ${a.password}${a.role === "superadmin" ? "" : "   (временный — при первом входе система попросит задать свой)"}`),
  "",
  "После раздачи паролей удалите этот файл. Пароли хранятся на сервере только в виде хэша; восстановить их нельзя — только выдать новые («Пользователи и роли»).",
];
fs.writeFileSync(OUT, "﻿" + lines.join("\r\n") + "\r\n", "utf8");
console.log(check.join("\n"));
console.log("Логины и пароли записаны в файл:", path.resolve(OUT));
