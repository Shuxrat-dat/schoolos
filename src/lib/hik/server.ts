/**
 * Приём событий от терминалов распознавания лиц Hikvision (DS-K1T341CM и аналогичные, протокол ISAPI).
 *
 * Терминал сам отправляет каждое событие доступа на сервер школы («HTTP Listening» / «Event Alarm» в веб-интерфейсе
 * терминала). Сервер складывает события в очередь (файл data/hik-events.jsonl), а приложение в браузере
 * забирает новые события по курсору и проводит их через журнал проходов. Так все компьютеры школы
 * получают одни и те же проходы.
 *
 * Только для сервера (Node.js): использует файловую систему.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

export interface HikEvent {
  /** Порядковый номер в очереди сервера (растёт монотонно). */
  seq: number;
  /** IP терминала, отправившего событие. */
  ip: string;
  /** Дата и время события по часам терминала: YYYY-MM-DD и HH:MM:SS. */
  date: string; time: string;
  /** Номер сотрудника (Employee No.) из терминала и номер карты, если проход был по карте. */
  employeeNo: string; cardNo: string; name: string;
  major: number; minor: number;
  /** checkIn / checkOut, если на терминале включён режим учёта рабочего времени. */
  attendance?: string;
  verifyMode?: string;
  receivedAt: string;
}

export interface DeviceSeen { ip: string; lastSeen: string; events: number; rejected: number }

const DATA_DIR = process.env.SCHOOLOS_DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "hik-events.jsonl");
const KEEP = 20000;

/** Коды отказов (major 5): лицо не распознано, карта без прав, вне расписания и т.п. Их не считаем проходом. */
const FAIL_MINORS = new Set([0x06, 0x07, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x14, 0x27, 0x28, 0x4c, 0x4e, 0x50, 0x52, 0x54, 0x56, 0x58, 0x5a, 0x5c, 0x5e, 0x60, 0x62, 0x64, 0x66, 0x68, 0x6a, 0x6c, 0x70, 0x72, 0x74, 0x76, 0x78, 0x7a, 0x7c, 0x7e, 0x80, 0x82, 0x84, 0x86, 0x88, 0x8a, 0x8c, 0x8e, 0x90, 0x92, 0x94, 0x96]);

type State = { events: HikEvent[]; seq: number; devices: Map<string, DeviceSeen>; keys: Set<string>; queue: string };
const g = globalThis as unknown as { __hikState?: Promise<State> };

const keyOf = (e: Pick<HikEvent, "ip" | "date" | "time" | "employeeNo" | "cardNo">) => `${e.ip}|${e.date}T${e.time}|${e.employeeNo}|${e.cardNo}`;
async function load(): Promise<State> {
  const st: State = { events: [], seq: 0, devices: new Map(), keys: new Set(), queue: "" };
  // Идентификатор очереди: если папку data очистили, приложение увидит новую очередь и заберёт её с начала.
  const qFile = path.join(DATA_DIR, "hik-queue-id");
  try { st.queue = (await fs.readFile(qFile, "utf8")).trim(); } catch { /* нет файла */ }
  if (!st.queue) { st.queue = Date.now().toString(36); await fs.mkdir(DATA_DIR, { recursive: true }); await fs.writeFile(qFile, st.queue, "utf8"); }
  try {
    const raw = await fs.readFile(FILE, "utf8");
    for (const line of raw.split("\n")) {
      if (!line.trim()) continue;
      try { const e = JSON.parse(line) as HikEvent; st.events.push(e); st.seq = Math.max(st.seq, e.seq); st.keys.add(keyOf(e)); } catch { /* битая строка */ }
    }
    if (st.events.length > KEEP) st.events = st.events.slice(-KEEP);
  } catch { /* файла ещё нет */ }
  return st;
}
const state = () => (g.__hikState ??= load());

/* ---------- разбор того, что прислал терминал ---------- */
type Raw = Record<string, unknown>;
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v)).trim();

/** Вытаскивает объекты событий из тела запроса: JSON, multipart (event_log + фото) или XML старых прошивок. */
export function extractPayloads(body: string, contentType: string): Raw[] {
  const out: Raw[] = [];
  const tryJson = (t: string) => { const s = t.trim(); if (!s.startsWith("{")) return; try { out.push(JSON.parse(s) as Raw); } catch { /* не JSON */ } };
  const handle = (content: string) => { if (/<EventNotificationAlert/i.test(content)) out.push(fromXml(content)); else tryJson(content); };
  if (/multipart/i.test(contentType)) {
    const b = /boundary="?([^";]+)"?/i.exec(contentType)?.[1];
    for (const p of b ? body.split(`--${b}`) : [body]) {
      const i = p.indexOf("\r\n\r\n");
      handle(i >= 0 ? p.slice(i + 4) : p);
    }
  } else handle(body);
  return out;
}
function fromXml(x: string): Raw {
  const tag = (n: string) => new RegExp(`<${n}>([^<]*)</${n}>`, "i").exec(x)?.[1] ?? "";
  return {
    ipAddress: tag("ipAddress"), dateTime: tag("dateTime"), eventType: tag("eventType"),
    AccessControllerEvent: { majorEventType: Number(tag("majorEventType")) || 0, subEventType: Number(tag("subEventType")) || 0, employeeNoString: tag("employeeNoString") || tag("employeeNo"), cardNo: tag("cardNo"), name: tag("name"), attendanceStatus: tag("attendanceStatus") },
  };
}

/** dateTime терминала «2026-11-30T11:28:05+05:00» → дата и время по часам терминала. */
function splitDateTime(dt: string) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)/.exec(dt);
  if (m) return { date: m[1], time: m[2].length === 5 ? `${m[2]}:00` : m[2] };
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` };
}

/** Сохраняет события из одного запроса терминала. Возвращает, сколько проходов принято. */
export async function ingest(payloads: Raw[], remoteIp: string): Promise<{ accepted: number; rejected: number }> {
  const st = await state();
  const now = new Date().toISOString();
  const fresh: HikEvent[] = [];
  let rejected = 0;
  for (const p of payloads) {
    const ip = str(p.ipAddress) || remoteIp || "unknown";
    const dev = st.devices.get(ip) ?? { ip, lastSeen: now, events: 0, rejected: 0 };
    dev.lastSeen = now;
    st.devices.set(ip, dev);
    const a = (p.AccessControllerEvent ?? p.accessControllerEvent) as Raw | undefined;
    if (!a) continue; // heartbeat или событие другого типа
    const major = Number(a.majorEventType ?? a.major ?? 0), minor = Number(a.subEventType ?? a.minor ?? 0);
    const employeeNo = str(a.employeeNoString ?? a.employeeNo), cardNo = str(a.cardNo);
    if (major !== 5 || (!employeeNo && !cardNo) || FAIL_MINORS.has(minor)) { if (major === 5) { dev.rejected++; rejected++; } continue; }
    const { date, time } = splitDateTime(str(p.dateTime));
    const e: HikEvent = { seq: 0, ip, date, time, employeeNo, cardNo, name: str(a.name), major, minor, attendance: str(a.attendanceStatus) || undefined, verifyMode: str(a.currentVerifyMode) || undefined, receivedAt: now };
    const k = keyOf(e);
    if (st.keys.has(k)) continue; // терминал повторил отправку
    st.keys.add(k);
    e.seq = ++st.seq;
    dev.events++;
    fresh.push(e);
  }
  if (fresh.length) {
    st.events.push(...fresh);
    if (st.events.length > KEEP) st.events.splice(0, st.events.length - KEEP);
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.appendFile(FILE, fresh.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8");
  }
  return { accepted: fresh.length, rejected };
}

export async function eventsAfter(after: number, limit = 500) {
  const st = await state();
  // Курсор больше последнего номера — очередь на сервере начата заново: отдаём всё с начала.
  const from = after > st.seq ? 0 : after;
  const list = st.events.filter((e) => e.seq > from).slice(0, limit);
  return { events: list, last: st.seq, queue: st.queue, devices: [...st.devices.values()] };
}

/** Только адреса локальной сети школы: сервер не должен ходить по произвольным адресам. */
export function isPrivateIp(ip: string) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m || m.slice(1).some((x) => Number(x) > 255)) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
