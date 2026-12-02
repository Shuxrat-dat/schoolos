/**
 * ИИ-помощник SchoolOS: посредник между браузером и Google Gemini (только Node.js).
 *
 * Ключ Gemini хранится в настройках школы на сервере и в браузеры сотрудников не передаётся (кроме руководителей,
 * которые его вводят). Сервер добавляет системную инструкцию и описание инструментов; сами инструменты
 * (поиск ученика, открытие страницы, добавление ученика…) выполняет браузер над данными, которые этому
 * пользователю уже разрешено видеть, — поэтому помощник не может обойти права роли.
 */
import { today } from "../logic";
import { ROLES } from "../app";
import { SLOT_TIMES } from "../seed";
import type { AppUser } from "../types";
import { mem } from "./db";

const API = process.env.SCHOOLOS_GEMINI_API || "https://generativelanguage.googleapis.com";
/** Бесплатные модели по порядку: если первая недоступна для ключа — пробуем следующую. */
const MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"];

export const TOOLS = [{
  functionDeclarations: [
    { name: "find_students", description: "Найти учеников по ФИО (можно часть), ID, номеру карты или телефону родителя. Можно ограничить классом.", parameters: { type: "object", properties: { query: { type: "string", description: "Что искать: фамилия, имя, ID, телефон" }, classId: { type: "string", description: "Класс, например 5-A" } }, required: ["query"] } },
    { name: "get_student", description: "Подробная карточка ученика по ID: класс, родители и телефоны, оплата, питание, присутствие сегодня.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
    { name: "find_class", description: "Информация о классе: классный руководитель, число учеников, кто сегодня в школе, должники.", parameters: { type: "object", properties: { classId: { type: "string", description: "Например 5-A, 11-B" } }, required: ["classId"] } },
    { name: "find_teacher", description: "Найти учителя по ФИО или предмету.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
    { name: "school_today", description: "Сводка школы на сегодня: сколько учеников, пришли, отсутствуют, опоздали, сейчас в школе, должники.", parameters: { type: "object", properties: {} } },
    { name: "list_absent", description: "Кто сегодня не пришёл в школу (можно по классу).", parameters: { type: "object", properties: { classId: { type: "string" } } } },
    { name: "list_debtors", description: "Ученики с просроченной оплатой и сумма долга (можно по классу).", parameters: { type: "object", properties: { classId: { type: "string" } } } },
    { name: "get_schedule", description: "Расписание класса на день недели (1 — понедельник … 6 — суббота). Без дня — сегодня.", parameters: { type: "object", properties: { classId: { type: "string" }, day: { type: "integer" } }, required: ["classId"] } },
    { name: "open_page", description: "Открыть страницу программы: раздел (например /payments, /schedule, /telegram), карточку ученика /students/ID или класс /classes/ID.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
    { name: "add_student", description: "Подготовить добавление нового ученика. Пользователь подтвердит кнопкой. Обязательно: фамилия, имя, класс.", parameters: { type: "object", properties: {
      last: { type: "string", description: "Фамилия" }, first: { type: "string", description: "Имя" }, patr: { type: "string", description: "Отчество" }, classId: { type: "string", description: "Класс, например 5-A" },
      birth: { type: "string", description: "Дата рождения ДД.ММ.ГГГГ" }, gender: { type: "string", enum: ["M", "F"] }, parentName: { type: "string", description: "ФИО родителя" },
      parentRelation: { type: "string", description: "Мать, Отец, Бабушка…" }, parentPhone: { type: "string", description: "Телефон родителя" }, tuition: { type: "number", description: "Стоимость обучения в месяц, сум" } }, required: ["last", "first", "classId"] } },
  ],
}];

const GUIDE = `Как работать в программе (кратко):
- Ученики: «Ученики» → «Загрузить из Excel» (шаблон там же) или «Добавить ученика». Телефон родителя обязателен — по нему работает Telegram-бот.
- Расписание: «Расписание» → «Загрузить из Excel» (Класс, День, Урок, Предмет, Учитель, Кабинет) или «+» в пустой клетке.
- Уроки: «Уроки» → «Создать уроки по расписанию» на неделю/месяц; учителя вписывают темы, оценки, домашние задания.
- Турникеты: лица загружаются в терминалы Hikvision через iVMS-4200, номер человека (Employee No.) = ID ученика. Терминал: HTTP Listening на адрес сервера /api/hik/event.
- Telegram-бот: «Telegram-бот» → «Подключение» → токен от @BotFather; памятка для родителей во вкладке «Родители».
- Оплата: карточка ученика → «Принять платёж»; «Задолженности» → «Напомнить».
- Кухня: утром «Кухня и питание» → «Сформировать план кухни».
- Пользователи и пароли: «Пользователи и роли» (только руководство).`;

function systemPrompt(u: AppUser, school: string) {
  const d = new Date();
  const dow = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"][d.getDay()];
  return `Ты — помощник школьной программы SchoolOS в школе «${school}». Сегодня ${today()}, ${dow}. Уроки: ${SLOT_TIMES.join(", ")}.
Пользователь: ${u.name}, роль «${ROLES.find((r) => r.id === u.role)?.ru ?? u.role}».
Правила:
- Отвечай кратко и по делу, на языке пользователя (русский или узбекский). Без markdown-таблиц.
- Данные школы бери только через инструменты, ничего не выдумывай. Если инструмент ничего не нашёл — так и скажи.
- Когда просят найти или открыть ученика/класс — найди и вызови open_page с его страницей.
- Когда просят записать/добавить ученика — сразу вызывай add_student с тем, что сказано (класс приводи к виду «5-A»); не переспрашивай необязательные поля. Программа покажет карточку для подтверждения.
- Не показывай ID и технические поля без надобности. Телефоны родителей — только если о них спросили.
- Вопросы «как сделать» отвечай по справке ниже, коротко, шагами.
${GUIDE}`;
}

/* ---------- ограничение частоты: 40 запросов в минуту на пользователя ---------- */
const g = globalThis as unknown as { __sosAiRate?: Map<string, number[]> };
const rate: Map<string, number[]> = (g.__sosAiRate ??= new Map<string, number[]>());
function allowed(userId: string) {
  const now = Date.now();
  const list = (rate.get(userId) ?? []).filter((t) => now - t < 60000);
  if (list.length >= 40) return false;
  list.push(now); rate.set(userId, list);
  return true;
}

type Part = Record<string, unknown>;
interface GeminiResp { candidates?: { content?: { role?: string; parts?: Part[] }; finishReason?: string }[]; error?: { code?: number; message?: string; status?: string } }

/** Два вида ключей Google: AI Studio («AIza…») и Vertex AI («AQ.…»). У них разные адреса, поэтому пробуем оба. */
type RouteId = "ai" | "vx";
const VERTEX = process.env.SCHOOLOS_VERTEX_API || "https://aiplatform.googleapis.com";
const ROUTES: Record<RouteId, { models: string[]; url: (model: string, key: string) => string; headers: (key: string) => Record<string, string> }> = {
  ai: { models: MODELS, url: (m) => `${API}/v1beta/models/${m}:generateContent`, headers: (k) => ({ "x-goog-api-key": k }) },
  vx: { models: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"], url: (m, k) => `${VERTEX}/v1/publishers/google/models/${m}:generateContent?key=${encodeURIComponent(k)}`, headers: () => ({}) },
};

async function send(route: RouteId, model: string, key: string, body: Record<string, unknown>) {
  const r = await fetch(ROUTES[route].url(model, key), {
    method: "POST", headers: { "Content-Type": "application/json", ...ROUTES[route].headers(key) }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000), cache: "no-store",
  });
  return { status: r.status, j: (await r.json().catch(() => ({}))) as GeminiResp };
}
async function callGemini(route: RouteId, model: string, key: string, body: Record<string, unknown>) {
  // Без «размышлений» модель отвечает в разы быстрее; не все модели знают такую настройку — тогда без неё.
  const fast = { ...body, generationConfig: { ...(body.generationConfig as object), thinkingConfig: { thinkingBudget: 0 } } };
  const r = await send(route, model, key, fast);
  if (r.status === 400 && /thinking/i.test(r.j.error?.message ?? "")) return send(route, model, key, body);
  return r;
}

/**
 * Запрос к Gemini с перебором: сначала сохранённая рабочая пара «адрес:модель», затем остальные.
 * Ошибка одной модели или адреса не обрывает запрос — пробуем следующие. Если ничего не вышло, возвращаем самую полезную причину.
 */
async function generate(key: string, preferred: string | undefined, body: Record<string, unknown>) {
  const order: RouteId[] = key.startsWith("AQ.") ? ["vx", "ai"] : ["ai", "vx"];
  const pairs: [RouteId, string][] = order.flatMap((r) => ROUTES[r].models.map((m): [RouteId, string] => [r, m]));
  const pref = preferred?.includes(":") ? (preferred.split(":") as [RouteId, string]) : undefined;
  if (pref && ROUTES[pref[0]]) pairs.unshift(pref);
  const tried = new Set<string>();
  const fails: { route: RouteId; status: number; j: GeminiResp }[] = [];
  let net = "";
  for (const [route, model] of pairs) {
    if (tried.has(route + model)) continue;
    tried.add(route + model);
    try {
      const { status, j } = await callGemini(route, model, key, body);
      if (status === 200) return { ok: true as const, model: `${route}:${model}`, content: j.candidates?.[0] };
      if (status !== 404) fails.push({ route, status, j });
    } catch (e) {
      net = (e as Error).name === "TimeoutError" ? "Gemini не ответил за 45 секунд." : "Нет связи с Gemini. Проверьте интернет на компьютере-сервере.";
    }
  }
  const codes = [...new Set(fails.map((f) => `${f.route === "vx" ? "Vertex" : "AI Studio"} ${f.status}`))].join(", ");
  const by = (pred: (f: (typeof fails)[number]) => boolean) => fails.find(pred);
  const limit = by((f) => f.status === 429), down = by((f) => f.status >= 500);
  const auth = by((f) => f.status === 401 || f.status === 403 || (f.status === 400 && /API key/i.test(f.j.error?.message ?? "")));
  if (limit) return { ok: false as const, error: "Лимит Gemini на эту минуту исчерпан. Подождите минуту и повторите." };
  if (net && !fails.length) return { ok: false as const, error: net };
  if (down) return { ok: false as const, error: `Сервис Gemini сейчас не отвечает (${codes}). Повторите через минуту.` };
  if (auth) return { ok: false as const, error: `Ключ Gemini не принят (${codes}). Проверьте, что ключ скопирован целиком и что для него включён Gemini API.` };
  const other = fails[0];
  return { ok: false as const, error: other ? `${other.j.error?.message ?? "Ошибка Gemini"} (${codes})` : "Ни одна модель Gemini не доступна для этого ключа." };
}

/** Один шаг диалога: история → ответ модели (текст и/или вызовы инструментов). */
export async function assistantStep(u: AppUser, contents: unknown[]) {
  const st = (await mem()).st.db?.settings;
  const key = (st?.geminiKey ?? "").trim();
  if (!key) return { error: "no-key" as const };
  if (!allowed(u.id)) return { error: "Слишком много запросов. Подождите минуту." };
  const body = { systemInstruction: { parts: [{ text: systemPrompt(u, st?.school ?? "") }] }, contents: contents.slice(-30), tools: TOOLS, generationConfig: { temperature: 0.2, maxOutputTokens: 2048 } };
  const r = await generate(key, st?.geminiModel, body);
  if (!r.ok) return { error: r.error };
  return { model: r.model, content: { role: "model", parts: r.content?.content?.parts ?? [] }, finish: r.content?.finishReason };
}

/** Проверка ключа перед сохранением (руководители). */
export async function checkGeminiKey(key: string) {
  const r = await generate(key.trim(), undefined, { contents: [{ role: "user", parts: [{ text: "Ответь одним словом: готов" }] }], generationConfig: { maxOutputTokens: 20 } });
  return r.ok ? { ok: true as const, model: r.model } : { ok: false as const, error: r.error };
}
