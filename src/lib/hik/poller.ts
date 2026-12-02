/**
 * Резервный опрос терминалов Hikvision по ISAPI.
 *
 * Основной канал — терминал сам присылает события (HTTP Listening). Если сервер был выключен или сеть пропадала,
 * эти события терялись бы. Поэтому раз в минуту сервер сам запрашивает у каждого терминала журнал проходов
 * (POST /ISAPI/AccessControl/AcsEvent) начиная с последнего полученного времени. Повторы отсекает очередь событий.
 *
 * Логин и пароль терминала хранятся только на сервере (data/hik-devices.json) и никогда не отдаются в браузер.
 * Только для сервера (Node.js).
 */
import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { ingest, isPrivateIp } from "./server";

export interface DeviceConfig {
  ip: string; user: string; pass: string; enabled: boolean;
  /** Время последнего события, полученного опросом (по часам терминала, ISO с поясом). */
  lastTime?: string;
  lastPoll?: string; lastOk?: boolean; lastError?: string; lastCount?: number;
}
/** То, что можно показать в браузере: без пароля. */
export type DevicePublic = Omit<DeviceConfig, "pass"> & { hasPassword: boolean };

const DATA_DIR = process.env.SCHOOLOS_DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "hik-devices.json");
const POLL_MS = 60_000;

const g = globalThis as unknown as { __hikPoller?: { timer?: ReturnType<typeof setInterval>; running: boolean } };

async function readAll(): Promise<DeviceConfig[]> {
  try { return JSON.parse(await fs.readFile(FILE, "utf8")) as DeviceConfig[]; } catch { return []; }
}
async function writeAll(list: DeviceConfig[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(list, null, 2), "utf8");
  await fs.rename(tmp, FILE);
}
const publicOf = (d: DeviceConfig): DevicePublic => { const { pass, ...rest } = d; return { ...rest, hasPassword: !!pass }; };

export async function listDevices(): Promise<DevicePublic[]> { return (await readAll()).map(publicOf); }

/** Сохраняет доступ к терминалу. Пустой пароль — оставить прежний. */
export async function saveDevice(p: { ip: string; user: string; pass?: string; enabled?: boolean; oldIp?: string }): Promise<DevicePublic> {
  if (!isPrivateIp(p.ip)) throw new Error("Укажите IP-адрес локальной сети");
  const list = await readAll();
  const prev = list.find((d) => d.ip === (p.oldIp || p.ip));
  const moved = !!prev && prev.ip !== p.ip;
  const next: DeviceConfig = {
    ...(prev && !moved ? prev : {}),
    ip: p.ip, user: (p.user ?? "").trim() || "admin", pass: p.pass ? p.pass : prev?.pass ?? "", enabled: p.enabled ?? true,
  };
  await writeAll([...list.filter((d) => d.ip !== prev?.ip && d.ip !== p.ip), next]);
  return publicOf(next);
}
export async function removeDevice(ip: string) { await writeAll((await readAll()).filter((d) => d.ip !== ip)); }

/* ---------- HTTP Digest (так авторизуются терминалы Hikvision) ---------- */
const md5 = (s: string) => createHash("md5").update(s).digest("hex");
function parseChallenge(h: string) {
  const out: Record<string, string> = {};
  for (const m of h.replace(/^Digest\s+/i, "").matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3];
  return out;
}
type Init = { method: string; body?: string; headers?: Record<string, string> };
async function digestFetch(url: string, init: Init, user: string, pass: string, timeoutMs = 8000) {
  const opts = (extra?: Record<string, string>) => ({ ...init, headers: { ...init.headers, ...extra }, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" as const });
  const first = await fetch(url, opts());
  if (first.status !== 401) return first;
  const ch = first.headers.get("www-authenticate") ?? "";
  // Некоторые прошивки допускают Basic.
  if (!/digest/i.test(ch)) return fetch(url, opts({ Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` }));
  const c = parseChallenge(ch);
  const u = new URL(url), uri = u.pathname + u.search;
  const nc = "00000001", cnonce = randomBytes(8).toString("hex");
  const ha1 = md5(`${user}:${c.realm}:${pass}`), ha2 = md5(`${init.method}:${uri}`);
  const qop = c.qop?.split(",").map((x) => x.trim()).includes("auth") ? "auth" : undefined;
  const response = qop ? md5(`${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5(`${ha1}:${c.nonce}:${ha2}`);
  const parts = [`username="${user}"`, `realm="${c.realm}"`, `nonce="${c.nonce}"`, `uri="${uri}"`, `response="${response}"`, `algorithm=MD5`];
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  if (c.opaque) parts.push(`opaque="${c.opaque}"`);
  return fetch(url, opts({ Authorization: `Digest ${parts.join(", ")}` }));
}

/* ---------- время в формате терминала ---------- */
function isoWithOffset(d: Date) {
  const p = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off >= 0 ? "+" : "-"}${p(Math.trunc(off / 60))}:${p(off % 60)}`;
}

type AcsInfo = Record<string, unknown> & { time?: string; major?: number; minor?: number };
type AcsResp = { AcsEvent?: { responseStatusStrg?: string; InfoList?: AcsInfo[] } };

/** Забирает журнал одного терминала с последнего полученного времени (при первом опросе — с начала дня). */
async function pollDevice(d: DeviceConfig): Promise<DeviceConfig> {
  const now = new Date();
  const from = d.lastTime ? new Date(new Date(d.lastTime).getTime() - 2 * 60_000) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTime = isoWithOffset(from), endTime = isoWithOffset(new Date(now.getTime() + 60 * 60_000));
  const url = `http://${d.ip}/ISAPI/AccessControl/AcsEvent?format=json`;
  const searchID = randomBytes(6).toString("hex");
  let pos = 0, total = 0, lastTime = d.lastTime;
  const fail = (lastError: string): DeviceConfig => ({ ...d, lastPoll: now.toISOString(), lastOk: false, lastError });
  try {
    for (let page = 0; page < 200; page++) {
      const body = JSON.stringify({ AcsEventCond: { searchID, searchResultPosition: pos, maxResults: 30, major: 5, minor: 0, startTime, endTime } });
      const r = await digestFetch(url, { method: "POST", body, headers: { "Content-Type": "application/json" } }, d.user, d.pass);
      if (r.status === 401) return fail("Неверный логин или пароль терминала");
      if (!r.ok) return fail(`Терминал ответил ошибкой ${r.status}`);
      const j = (await r.json()) as AcsResp;
      const list = j.AcsEvent?.InfoList ?? [];
      if (list.length) {
        await ingest(list.map((e) => ({ ipAddress: d.ip, dateTime: e.time, AccessControllerEvent: { ...e, majorEventType: e.major, subEventType: e.minor } })), d.ip);
        for (const e of list) if (e.time && (!lastTime || new Date(e.time) > new Date(lastTime))) lastTime = e.time;
      }
      total += list.length;
      pos += list.length;
      if (j.AcsEvent?.responseStatusStrg !== "MORE" || !list.length) break;
    }
    return { ...d, lastTime, lastPoll: now.toISOString(), lastOk: true, lastError: undefined, lastCount: total };
  } catch {
    return fail("Терминал не отвечает (нет связи)");
  }
}

/** Опрашивает все включённые терминалы (или один по IP). Повторный запуск во время опроса пропускается. */
export async function pollAll(onlyIp?: string): Promise<DevicePublic[]> {
  const st = (g.__hikPoller ??= { running: false });
  if (st.running) return listDevices();
  st.running = true;
  try {
    const targets = (await readAll()).filter((d) => d.enabled && d.pass && (!onlyIp || d.ip === onlyIp));
    const results = await Promise.all(targets.map(pollDevice));
    // Перечитываем файл: пока шёл опрос, администратор мог изменить настройки.
    const fresh = await readAll();
    const merged = fresh.map((d) => {
      const r = results.find((x) => x.ip === d.ip);
      return r ? { ...d, lastTime: r.lastTime, lastPoll: r.lastPoll, lastOk: r.lastOk, lastError: r.lastError, lastCount: r.lastCount } : d;
    });
    if (results.length) await writeAll(merged);
    return merged.map(publicOf);
  } finally { st.running = false; }
}

/** Запускается один раз при старте сервера (src/instrumentation.ts). */
export function startPoller() {
  const st = (g.__hikPoller ??= { running: false });
  if (st.timer) return;
  const tick = () => { pollAll().catch(() => { /* ошибки сохраняются по каждому терминалу */ }); };
  setTimeout(tick, 5_000); // сразу после запуска догоняем пропущенное, пока сервер был выключен
  st.timer = setInterval(tick, POLL_MS);
}
