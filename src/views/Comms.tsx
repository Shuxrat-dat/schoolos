"use client";
/* eslint-disable @next/next/no-img-element -- QR-код бота хранится как data URL, оптимизация next/image не нужна */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { BellRing, Bot, Check, CheckCheck, Download, MessageSquareText, Megaphone, RefreshCw, Send, Settings2, Smartphone, UserRoundCheck, XCircle } from "lucide-react";
import { useApp } from "@/lib/store";
import type { Mailing, Notification, Student } from "@/lib/types";
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, Toggle } from "@/components/ui";
import { useExtra } from "@/lib/extra";
import { BTN as BOT_BTN, T as BOT_T, answer as botAnswer, kidLine, type BtnKey, type Lang as BotLang } from "@/lib/botText";
import { DataTable } from "@/components/DataTable";
import { exportRows, fmtDate, num, TODAY, nowHM, uzs } from "@/lib/utils";
import { myChildId } from "@/lib/app";
import { notifTone, NOTIF_LABEL } from "./Dashboard";
import { primaryGuardian, shortName, useMaps } from "./Students";

const TEMPLATES: [string, string][] = [
  ["Вход", "Уважаемый родитель!\nВаш ребёнок Алиев Азиз прошёл через главный вход школы.\nВремя: 08:12\nДата: 16.11.2026"],
  ["Выход", "Ваш ребёнок Алиев Азиз покинул территорию школы.\nВремя: 14:35"],
  ["Отсутствие", "Ваш ребёнок Алиев Азиз отсутствует на занятиях сегодня. Если это не так — свяжитесь со школой."],
  ["Опоздание", "Ваш ребёнок Алиев Азиз опоздал на занятия. Время входа: 08:47."],
  ["Приближается оплата", "Напоминание: до 20-го числа необходимо оплатить обучение — 2 000 000 UZS."],
  ["Оплата получена", "Оплата 2 000 000 UZS получена. Квитанция RC-26-001203. Спасибо!"],
  ["Новое домашнее задание", "Математика, 5-A: Дроби и действия с ними — упр. 12–18. Срок: 18.11.2026."],
  ["Изменение расписания", "Замена в расписании 5-A: четверг, 2 урок — Английский язык, учитель Назарова С."],
  ["Сообщение администрации", "Родительское собрание состоится 20 ноября в 18:00 в актовом зале."],
];

function Bubble({ text, time, bot = true, children }: { text: string; time?: string; bot?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`flex ${bot ? "justify-start" : "justify-end"}`}>
      <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-[13px] leading-snug shadow-sm ${bot ? "rounded-tl-sm bg-white text-ink" : "rounded-tr-sm bg-[#d8f0c6] text-ink"}`}>
        <p className="whitespace-pre-line">{text}</p>{children}{time && <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-ink3">{time}{!bot && <CheckCheck size={11} className="text-sky" />}</p>}
      </div>
    </div>
  );
}

function NotifTable({ rows }: { rows: Notification[] }) {
  const { retryNotification } = useApp();
  const { stu } = useMaps();
  const [fk, setFk] = useState("all"), [fs, setFs] = useState("all");
  const data = rows.filter((n) => (fk === "all" || n.kind === fk) && (fs === "all" || n.status === fs));
  const kinds = [...new Set(rows.map((n) => n.kind))];
  const cols = useMemo<ColumnDef<Notification>[]>(() => [
    { id: "t", header: "Время", accessorFn: (n) => n.date + n.time, cell: ({ row: { original: n } }) => <span className="tnum whitespace-nowrap">{n.date === TODAY ? "Сегодня" : fmtDate(n.date)} {n.time}</span> },
    { id: "s", header: "Ученик", accessorFn: (n) => stu.get(n.studentId)?.fullName, cell: ({ row: { original: n } }) => { const s = stu.get(n.studentId); return s ? <div className="flex items-center gap-2"><Avatar name={shortName(s)} size={26} /><span className="font-medium">{shortName(s)}</span></div> : "—"; } },
    { accessorKey: "kind", header: "Тип", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> },
    { accessorKey: "channel", header: "Канал", cell: ({ getValue }) => <Badge tone={getValue() === "sms" ? "warn" : "sky"}>{getValue() === "sms" ? "SMS" : "Telegram"}</Badge> },
    { accessorKey: "to", header: "Получатель", cell: ({ getValue }) => <span className="tnum text-ink2">{String(getValue())}</span> },
    { accessorKey: "text", header: "Текст", enableSorting: false, cell: ({ getValue }) => <span className="block max-w-64 truncate text-ink2">{String(getValue()).replace(/\n/g, " ")}</span> },
    { accessorKey: "status", header: "Доставка", cell: ({ getValue }) => <Badge tone={notifTone(String(getValue()))} dot>{NOTIF_LABEL[String(getValue())]}</Badge> },
    { id: "a", header: "", enableSorting: false, cell: ({ row: { original: n } }) => (n.status === "failed" || n.status === "pending") ? <Button size="sm" icon={RefreshCw} onClick={() => retryNotification(n.id)}>Повторить</Button> : null },
  ], [stu, retryNotification]);
  return <DataTable data={data} columns={cols} pageSize={10} initialSort={[{ id: "t", desc: true }]} searchText={(n) => `${stu.get(n.studentId)?.fullName} ${n.kind} ${n.to} ${n.text}`} searchPlaceholder="Поиск по истории отправки…"
    filters={<><div className="w-48"><Select value={fk} onChange={(e) => setFk(e.target.value)} aria-label="Тип"><option value="all">Все типы</option>{kinds.map((k) => <option key={k}>{k}</option>)}</Select></div><div className="w-40"><Select value={fs} onChange={(e) => setFs(e.target.value)} aria-label="Статус"><option value="all">Любой статус</option><option value="delivered">Доставлено</option><option value="sent">Отправлено</option><option value="pending">В очереди</option><option value="failed">Ошибка</option></Select></div></>}
    exportName="istoriya-otpravki" exportRow={(n) => ({ Дата: fmtDate(n.date), Время: n.time, Тип: n.kind, Канал: n.channel, Получатель: n.to, Статус: n.status })} />;
}

/* ---------------- Telegram ---------------- */
interface BotChat { chatId: number; name: string; username?: string; phone: string; children: string[]; studentIds: string[]; linkedAt: string; lastSeen?: string }
interface BotPending { chatId: number; name: string; username?: string; phone: string; at: string }
interface BotStatus { bot: { username: string; name: string } | null; error: string; lastOk: string; link: string; chats: BotChat[]; pending: BotPending[] }

/** Состояние бота с сервера (обновляется каждые 5 секунд, пока страница открыта). */
function useBotStatus(enabled: boolean) {
  const [st, setSt] = useState<BotStatus | null>(null);
  const load = useCallback(async () => {
    try { const r = await fetch("/api/telegram", { cache: "no-store" }); if (r.ok) setSt(await r.json()); } catch { /* сервер недоступен — покажем прошлое состояние */ }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, 5000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [enabled, load]);
  return { st, reload: load };
}
async function botPost(body: Record<string, unknown>) {
  const r = await fetch("/api/telegram", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; username?: string; name?: string };
}

export function TelegramPage() {
  const { db, role } = useApp();
  const manage = ["superadmin", "director", "admin"].includes(role);
  const [tab, setTab] = useState(role === "parent" ? "bot" : manage ? "connect" : "overview");
  const { st: bot, reload } = useBotStatus(manage);
  const guardians = db.students.flatMap((s) => s.guardians);
  const queued = db.notifications.filter((n) => n.channel === "telegram" && n.status === "pending").length;
  const failed = db.notifications.filter((n) => n.channel === "telegram" && n.status === "failed").length;
  const st = db.settings;
  const running = !!bot?.bot;
  return (
    <>
      <PageHeader title="Telegram-бот" sub="Бот для родителей: где ребёнок, расписание, оценки, оплата, питание и уведомления о приходе в школу"
        actions={manage ? <Badge tone={running ? "ok" : "bad"} dot>{running ? `Работает: @${bot!.bot!.username}` : st.tgToken ? "Бот не работает" : "Бот не настроен"}</Badge> : undefined} />
      {manage && <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Подключено родителей" value={num(bot?.chats.length ?? 0)} sub={`номеров в базе: ${num(new Set(guardians.map((g) => g.phone.replace(/\D/g, "").slice(-9)).filter((x) => x.length === 9)).size)}`} icon={UserRoundCheck} tone="sky" />
        <StatCard label="Ждут подтверждения" value={num(bot?.pending.length ?? 0)} sub="номер не найден в базе" icon={BellRing} tone={bot?.pending.length ? "warn" : "ok"} delay={40} />
        <StatCard label="В очереди" value={num(queued)} sub="родитель ещё не подключён" icon={Send} tone="brand" delay={80} />
        <StatCard label="Ошибки доставки" value={num(failed)} sub="Telegram не доставил" icon={XCircle} tone={failed ? "bad" : "ok"} delay={120} />
      </div>}
      <Card><div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[
        ...(manage ? [{ value: "connect", label: "Подключение", icon: Settings2 }, { value: "parents", label: "Родители", icon: UserRoundCheck, count: bot?.pending.length || undefined }] : []),
        ...(role !== "parent" ? [{ value: "overview", label: "Типы уведомлений", icon: BellRing }, { value: "history", label: "История отправки", icon: Send, count: db.notifications.length }] : []),
        { value: "bot", label: "Как выглядит бот", icon: Smartphone },
      ]} /></div>
        <div className="p-5">
          {tab === "connect" && manage && <BotSetup bot={bot} reload={reload} />}
          {tab === "parents" && manage && <BotParents bot={bot} reload={reload} />}
          {tab === "overview" && <NotifyTypes />}
          {tab === "history" && <NotifTable rows={db.notifications} />}
          {tab === "bot" && <BotPreview />}
        </div>
      </Card>
    </>
  );
}

function NotifyTypes() {
  const { db, patch, toast } = useApp();
  const st = db.settings;
  const keyOf = (t: string) => (t === "Вход" || t === "Выход" ? "Вход / выход" : t === "Приближается оплата" ? "Напоминание об оплате" : t === "Новое домашнее задание" ? "Домашнее задание" : t === "Сообщение администрации" ? "Сообщения администрации" : t);
  return (
    <>
      <p className="mb-4 text-sm text-ink2">Какие сообщения бот присылает родителям сам. Выключенные типы не отправляются.</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{TEMPLATES.map(([t, x]) => <div key={t} className="rounded-2xl bg-[#e7ebf0] p-3"><p className="mb-2 flex items-center justify-between text-xs font-medium text-ink2">{t}<Toggle checked={st.notifyTypes[keyOf(t)] ?? true} onChange={(v) => { patch((d) => ({ ...d, settings: { ...d.settings, notifyTypes: { ...d.settings.notifyTypes, [keyOf(t)]: v } } })); toast(`${t}: ${v ? "включено" : "отключено"}`, "info"); }} label={t} /></p><Bubble text={x} time="08:12" /></div>)}</div>
    </>
  );
}

/** Пошаговое подключение бота: токен от @BotFather → проверка → бот работает. */
function BotSetup({ bot, reload }: { bot: BotStatus | null; reload: () => void }) {
  const { db, patch, toast } = useApp();
  const st = db.settings;
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const connect = async () => {
    const t = token.trim();
    if (!/^\d{6,}:[\w-]{30,}$/.test(t)) { toast("Неверный формат токена", "error", "Токен выглядит как 123456789:AAH…, его выдаёт @BotFather"); return; }
    setBusy(true);
    const r = await botPost({ action: "check", token: t });
    setBusy(false);
    if (!r.ok) { toast("Telegram не принял токен", "error", r.error); return; }
    patch((d) => ({ ...d, settings: { ...d.settings, tgToken: t, tgOn: true, tgBot: "@" + r.username } }));
    setToken("");
    toast(`Бот @${r.username} подключён`, "success", "Через несколько секунд он начнёт отвечать родителям");
    setTimeout(reload, 4000);
  };
  const steps: [string, React.ReactNode][] = [
    ["Создайте бота в Telegram", <>Откройте в Telegram <b>@BotFather</b> → нажмите «Start» → отправьте <code className="rounded bg-slate-100 px-1">/newbot</code>. Введите название (например «Школа {st.school}») и имя на латинице, оканчивающееся на <b>bot</b> (например <code className="rounded bg-slate-100 px-1">sdm_school_bot</code>).</>],
    ["Скопируйте токен", <>BotFather пришлёт длинный токен вида <code className="rounded bg-slate-100 px-1">123456789:AAH…</code>. Вставьте его ниже и нажмите «Подключить».</>],
    ["Раздайте родителям памятку", <>На вкладке «Родители» распечатайте памятку. Родителю нужно открыть бота и нажать одну кнопку «Подключиться» — бот сам найдёт детей по номеру телефона из карточки ученика.</>],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <ol className="space-y-3">{steps.map(([t, x], i) => <li key={t} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand">{i + 1}</span><div><p className="text-sm font-semibold">{t}</p><p className="mt-0.5 text-sm text-ink2">{x}</p></div></li>)}</ol>
        <Field label={st.tgToken ? "Новый токен (если нужно заменить бота)" : "Токен бота"}><Input type="password" value={token} placeholder="123456789:AA…" autoComplete="off" onChange={(e) => setToken(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2"><Button variant="primary" icon={Bot} disabled={busy || !token.trim()} onClick={connect}>{busy ? "Проверяю…" : "Подключить"}</Button>
          {st.tgToken && <Button onClick={() => { patch((d) => ({ ...d, settings: { ...d.settings, tgOn: !d.settings.tgOn } })); setTimeout(reload, 1500); }}>{st.tgOn ? "Выключить бота" : "Включить бота"}</Button>}</div>
      </div>
      <div className="space-y-4">
        <div className={`rounded-2xl border p-4 ${bot?.bot ? "border-ok/30 bg-ok-50" : "border-line bg-slate-50"}`}>
          <p className="text-sm font-semibold">{bot?.bot ? `✅ Бот работает: @${bot.bot.username}` : st.tgToken ? "⏳ Бот не отвечает" : "Бот ещё не подключён"}</p>
          {bot?.bot && <p className="mt-1 text-sm text-ink2">Ссылка для родителей: <a className="font-medium text-brand" href={bot.link} target="_blank" rel="noreferrer">{bot.link.replace("https://", "")}</a></p>}
          {bot?.error && st.tgToken && <p className="mt-1 text-sm text-bad">{bot.error}</p>}
          {bot?.lastOk && <p className="mt-1 text-xs text-ink3">Последняя связь с Telegram: {bot.lastOk}</p>}
          <p className="mt-2 text-xs text-ink3">Серверу нужен только доступ в интернет — внешний адрес и HTTPS не нужны.</p>
        </div>
        <Field label="Телефон школы (родители увидят его в боте)"><Input value={st.phone ?? ""} placeholder="+998 71 123 45 67" onChange={(e) => patch((d) => ({ ...d, settings: { ...d.settings, phone: e.target.value } }))} /></Field>
        <Field label="Адрес школы"><Input value={st.address ?? ""} placeholder="г. Ташкент, ул. …" onChange={(e) => patch((d) => ({ ...d, settings: { ...d.settings, address: e.target.value } }))} /></Field>
      </div>
    </div>
  );
}

/** Подключённые родители, заявки с неизвестными номерами, памятка для печати. */
function BotParents({ bot, reload }: { bot: BotStatus | null; reload: () => void }) {
  const { db, toast } = useApp();
  const [pick, setPick] = useState<BotPending | BotChat | null>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [memo, setMemo] = useState(false);
  const found = q.trim().length >= 2 ? db.students.filter((s) => `${s.fullName} ${s.id} ${s.classId} ${s.guardians.map((g) => g.phone + " " + g.name).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  const open = (x: BotPending | BotChat) => { setPick(x); setQ(""); setSel("studentIds" in x ? x.studentIds : []); };
  const link = async () => {
    if (!pick) return;
    const r = await botPost({ action: "link", chatId: pick.chatId, studentIds: sel });
    if (r.error) { toast(r.error, "error"); return; }
    toast("Родитель подключён", "success", "Бот отправил ему сообщение"); setPick(null); reload();
  };
  const unlink = async (x: BotPending | BotChat, isChat: boolean) => {
    await botPost({ action: "unlink", chatId: x.chatId });
    toast(isChat ? "Родитель отключён от бота" : "Заявка отклонена", "info"); reload();
  };
  const noTg = db.students.filter((s) => s.status === "active" && !s.guardians.some((g) => g.telegram));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-50 p-4">
        <div className="min-w-0"><p className="text-sm font-semibold">Памятка для родителей</p><p className="text-sm text-ink2">Крупный текст, 3 шага, на русском и узбекском. Раздайте на собрании или отправьте фото в чат класса.</p></div>
        <Button variant="primary" icon={Megaphone} onClick={() => setMemo(true)} disabled={!bot?.bot}>Открыть памятку</Button>
      </div>

      {!!bot?.pending.length && <div><p className="mb-2 text-sm font-semibold">Ждут подтверждения ({bot.pending.length})</p>
        <p className="mb-3 text-sm text-ink2">Номер этих людей не найден в карточках учеников. Выберите их детей — бот сразу напишет родителю. Чтобы такого не было, указывайте телефон родителя в карточке ученика.</p>
        <ul className="divide-y divide-line2 rounded-xl border border-line">{bot.pending.map((p) => <li key={p.chatId} className="flex flex-wrap items-center gap-3 px-4 py-3"><Avatar name={p.name} size={34} /><div className="min-w-0 flex-1"><p className="font-medium">{p.name}{p.username && <span className="ml-1.5 text-xs text-ink3">@{p.username}</span>}</p><p className="tnum text-sm text-ink2">{p.phone} · {p.at}</p></div><Button size="sm" variant="primary" onClick={() => open(p)}>Выбрать детей</Button><Button size="sm" variant="ghost" onClick={() => unlink(p, false)}>Отклонить</Button></li>)}</ul></div>}

      <div><p className="mb-2 text-sm font-semibold">Подключённые родители ({bot?.chats.length ?? 0})</p>
        {!bot?.chats.length ? <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-ink3">Пока никто не подключился. Раздайте памятку родителям.</p> :
          <ul className="divide-y divide-line2 rounded-xl border border-line">{bot.chats.map((c) => <li key={c.chatId} className="flex flex-wrap items-center gap-3 px-4 py-3"><Avatar name={c.name} size={34} /><div className="min-w-0 flex-1"><p className="font-medium">{c.name}<span className="tnum ml-2 text-sm font-normal text-ink3">{c.phone}</span></p><p className="text-sm text-ink2">{c.children.join(", ")}</p></div><span className="text-xs text-ink3">с {c.linkedAt}</span><Button size="sm" onClick={() => open(c)}>Дети</Button><Button size="sm" variant="ghost" onClick={() => unlink(c, true)}>Отключить</Button></li>)}</ul>}
      </div>

      {noTg.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3"><p className="text-sm text-ink2">Ещё не подключены родители <b>{num(noTg.length)}</b> учеников. Список с телефонами — классным руководителям, чтобы помочь подключиться.</p>
        <Button icon={Download} onClick={() => exportRows(noTg.map((s) => ({ Класс: s.classId, Ученик: s.fullName, Родитель: primaryGuardian(s).name, Телефон: primaryGuardian(s).phone })).sort((x, y) => x.Класс.localeCompare(y.Класс)), "ne-podklyucheny-k-botu", "xls")}>Скачать список</Button></div>}

      <Modal open={!!pick} onClose={() => setPick(null)} title="Дети этого родителя" sub={pick ? `${pick.name} · ${pick.phone}` : ""}
        footer={<><Button onClick={() => setPick(null)}>Отмена</Button><Button variant="primary" disabled={!sel.length} onClick={link}>Подключить</Button></>}>
        <Field label="Найдите ученика: фамилия, класс или телефон"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Например: Алиев или 5-А" autoFocus /></Field>
        <ul className="mt-2">{found.map((s) => <li key={s.id}><label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50"><input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={sel.includes(s.id)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, s.id] : x.filter((i) => i !== s.id)))} /><span className="min-w-0 flex-1"><span className="font-medium">{s.fullName}</span><span className="block text-xs text-ink3">{s.classId} · {s.guardians.map((g) => `${g.name} ${g.phone}`).join(", ")}</span></span></label></li>)}</ul>
        {sel.length > 0 && <p className="mt-3 text-sm text-ink2">Выбрано: {sel.map((id) => { const s = db.students.find((x) => x.id === id); return s ? `${s.last} ${s.first} (${s.classId})` : id; }).join(", ")}</p>}
      </Modal>
      {memo && bot?.bot && <ParentMemo link={bot.link} username={bot.bot.username} school={db.settings.school} onClose={() => setMemo(false)} />}
    </div>
  );
}

/** Памятка для печати: крупно, 3 шага, два языка. */
function Step({ n, t, s }: { n: number; t: string; s: string }) {
  return <li className="flex gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-2xl font-bold text-white">{n}</span><div><p className="text-[22px] font-bold leading-snug">{t}</p><p className="mt-1 text-[17px] leading-snug text-ink2">{s}</p></div></li>;
}
/** QR-код бота из Telegram: уменьшаем до 360 px, чтобы хранить в настройках (~20 КБ). */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 360 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d"); if (!ctx) return reject(new Error("canvas"));
      ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/png")); URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error("Не удалось открыть картинку"));
    img.src = URL.createObjectURL(file);
  });
}
function ParentMemo({ link, username, school, onClose }: { link: string; username: string; school: string; onClose: () => void }) {
  const { db, patch, toast } = useApp();
  const qr = db.settings.tgQr;
  const short = link.replace("https://", "");
  const upload = (f?: File) => { if (!f) return; shrinkImage(f).then((d) => { patch((x) => ({ ...x, settings: { ...x.settings, tgQr: d } })); toast("QR-код добавлен в памятку", "success"); }).catch((e: Error) => toast(e.message, "error")); };
  const qrBox = qr ? <img src={qr} alt={`QR-код бота @${username}`} className="h-44 w-44 shrink-0 rounded-xl border border-line bg-white object-contain p-2" />
    : <label className="no-print grid h-44 w-44 shrink-0 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line p-3 text-center text-xs text-ink3 hover:bg-slate-50">Загрузить QR-код бота<input type="file" accept="image/*" className="sr-only" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>;
  return (
    <Modal open onClose={onClose} title="Памятка для родителей" size="xl" footer={<><Button onClick={onClose}>Закрыть</Button><Button variant="primary" onClick={() => window.print()}>Печать</Button></>}>
      <div className="print-area space-y-8 bg-white text-ink">
        <section>
          <div className="flex flex-wrap items-start gap-5"><div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold uppercase tracking-wide text-brand">{school}</p>
          <h2 className="mt-1 text-[30px] font-bold leading-tight">Узнавайте о ребёнке в Telegram</h2>
          <p className="mt-2 text-[18px] text-ink2">Где ребёнок сейчас, расписание, оценки, оплата, питание. Бот сам сообщит, когда ребёнок пришёл в школу и ушёл.</p></div>{qrBox}</div>
          <ol className="mt-6 space-y-6">
            <Step n={1} t="Откройте бота школы" s={`Наведите камеру телефона на QR-код или наберите в поиске Telegram: @${username}  (${short})`} />
            <Step n={2} t="Нажмите «СТАРТ» / «НАЧАТЬ»" s="Кнопка внизу экрана." />
            <Step n={3} t="Нажмите «📱 ПОДКЛЮЧИТЬСЯ», затем «OK»" s="Бот сам найдёт вашего ребёнка по номеру телефона. Всё! Дальше просто нажимайте кнопки внизу экрана." />
          </ol>
          <p className="mt-6 rounded-xl bg-slate-50 p-4 text-[16px] text-ink2">Номер телефона должен быть тот, который вы дали школе. Если бот пишет «номер не найден» — ничего не делайте: школа подтвердит, и бот напишет вам сам.</p>
        </section>
        <section className="border-t border-dashed border-line pt-6">
          <div className="flex flex-wrap items-center gap-5"><h2 className="min-w-0 flex-1 text-[26px] font-bold leading-tight">Farzandingiz haqida Telegramda bilib boring</h2>{qr && <img src={qr} alt="" className="h-32 w-32 shrink-0 rounded-xl border border-line bg-white object-contain p-2" />}</div>
          <ol className="mt-5 space-y-6">
            <Step n={1} t="Maktab botini oching" s={`Telefon kamerasini QR-kodga qarating yoki Telegram qidiruvida yozing: @${username}`} />
            <Step n={2} t="«START» / «BOSHLASH» ni bosing" s="Tugma ekranning pastida." />
            <Step n={3} t="«📱 ULANISH» ni, keyin «OK» ni bosing" s="Bot farzandingizni telefon raqamingiz bo‘yicha o‘zi topadi. Tamom! Keyin ekran pastidagi tugmalarni bosing." />
          </ol>
        </section>
        <div className="no-print rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand"><p><b>Как получить QR-код бота:</b> на телефоне откройте @{username} в Telegram → нажмите на имя бота вверху → значок QR-кода справа вверху → «Поделиться» → сохраните картинку и перешлите её на этот компьютер. Затем нажмите на рамку «Загрузить QR-код».</p>
          {qr && <button className="mt-1 underline" onClick={() => patch((x) => ({ ...x, settings: { ...x.settings, tgQr: undefined } }))}>Заменить QR-код</button>}</div>
      </div>
    </Modal>
  );
}

/** Превью: те же кнопки и те же ответы, что у настоящего бота (общий модуль lib/botText). */
function BotPreview() {
  const { db, role } = useApp();
  const extra = useExtra();
  const [lang, setLang] = useState<BotLang>("ru");
  const [sid, setSid] = useState(() => myChildId() || db.students[0]?.id || "");
  const s = db.students.find((x) => x.id === sid);
  const [thread, setThread] = useState<{ bot: boolean; text: string; t: string }[]>([]);
  if (!s) return <p className="py-10 text-center text-sm text-ink3">Добавьте учеников, чтобы увидеть, как бот отвечает родителю.</p>;
  const keys: BtnKey[] = ["where", "sched", "grades", "hw", "pay", "food", "att", "school"];
  const start = [{ bot: true, text: BOT_T[lang].linked(kidLine(s)), t: "08:00" }];
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="mx-auto w-full max-w-[360px]">
        <div className="overflow-hidden rounded-[32px] border-[7px] border-slate-900 bg-[#e7ebf0] shadow-2xl">
          <div className="flex items-center gap-3 bg-[#517da2] px-4 py-3 text-white"><span className="grid h-9 w-9 place-items-center rounded-full bg-white/20"><Bot size={18} /></span><div className="leading-tight"><p className="text-sm font-semibold">{db.settings.school}</p><p className="text-[11px] text-white/70">бот</p></div></div>
          <div className="h-[430px] space-y-2 overflow-y-auto p-3">{[...start, ...thread].map((m, i) => <Bubble key={i} bot={m.bot} text={m.text} time={m.t} />)}</div>
          <div className="grid grid-cols-2 gap-1.5 bg-white p-2">{keys.map((k) => <button key={k} onClick={() => setThread((t) => [...t, { bot: false, text: BOT_BTN[lang][k], t: nowHM() }, { bot: true, text: botAnswer(k, lang, db, extra as unknown as Record<string, unknown>, [s]), t: nowHM() }])} className="rounded-lg bg-[#e7ebf0] px-2 py-2.5 text-[13px] font-medium text-ink transition hover:bg-slate-300 active:scale-95">{BOT_BTN[lang][k]}</button>)}
            <button onClick={() => { setLang(lang === "ru" ? "uz" : "ru"); setThread([]); }} className="col-span-2 rounded-lg bg-[#e7ebf0] px-2 py-2 text-[13px] font-medium text-ink">{BOT_BTN[lang].lang}</button></div>
        </div>
      </div>
      <div className="space-y-4">
        {role !== "parent" && <Field label="Ребёнок в превью"><Select value={sid} onChange={(e) => { setSid(e.target.value); setThread([]); }}>{db.students.slice(0, 200).map((x: Student) => <option key={x.id} value={x.id}>{x.fullName} · {x.classId}</option>)}</Select></Field>}
        <Card className="p-5"><p className="text-sm font-semibold">Что видит родитель</p><ul className="mt-3 space-y-2 text-sm text-ink2">{["Где ребёнок сейчас: пришёл, ушёл, время по турникету", "Расписание на сегодня или на следующий учебный день", "Оценки по предметам и средний балл", "Домашние задания со сроками", "Оплату: сколько оплачено, сколько осталось, до какого числа", "Питание: план, оплата, меню на сегодня", "Посещаемость за месяц, опоздания, поведение", "Телефон школы и классного руководителя"].map((x) => <li key={x} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-ok" />{x}</li>)}</ul>
          <p className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand">Если у родителя несколько детей в школе, бот отвечает сразу про всех — выбирать ничего не нужно. Сам бот присылает: приход и уход ребёнка, опоздание, домашние задания, замены в расписании, рассылки школы.</p></Card>
      </div>
    </div>
  );
}

/* ---------------- SMS ---------------- */
export function SmsPage() {
  const { db, patch, toast } = useApp();
  const st = db.settings;
  const sms = db.notifications.filter((n) => n.channel === "sms");
  const sentToday = sms.filter((n) => n.date === TODAY).length;
  const delivered = sms.filter((n) => n.status === "delivered").length;
  return (
    <>
      <PageHeader title="SMS-уведомления" sub="Резервный канал и напоминания для родителей без Telegram" actions={<Badge tone={st.smsKey ? "ok" : "gray"} dot>{st.smsKey ? `Провайдер: ${st.smsProvider}` : "Провайдер не подключён"}</Badge>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Баланс провайдера" value={<span className="text-[22px]">{uzs(st.smsBalance, true)}</span>} sub={`${st.smsProvider} · ≈ ${num(Math.floor(st.smsBalance / 450))} SMS`} icon={MessageSquareText} tone="brand" /><StatCard label="Отправлено сегодня" value={sentToday} sub="SMS" icon={Send} tone="sky" delay={40} />
        <StatCard label="Доставлено" value={`${sms.length ? Math.round((delivered / sms.length) * 100) : 100}%`} sub={`${delivered} из ${sms.length}`} icon={Check} tone="ok" delay={80} /><StatCard label="Ошибки" value={sms.filter((n) => n.status === "failed").length} sub="недоставленные" icon={XCircle} tone="bad" delay={120} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-4 p-5 lg:col-span-1"><p className="text-sm font-semibold">SMS-провайдер</p>
          <Field label="Провайдер"><Select value={st.smsProvider} onChange={(e) => patch((d) => ({ ...d, settings: { ...d.settings, smsProvider: e.target.value } }))}>{["Eskiz.uz", "PlayMobile", "Twilio"].map((p) => <option key={p}>{p}</option>)}</Select></Field>
          <Field label="Имя отправителя (альфа-имя)"><Input value={st.smsSender ?? ""} placeholder="SCHOOL" maxLength={11} onChange={(e) => patch((d) => ({ ...d, settings: { ...d.settings, smsSender: e.target.value } }))} /></Field><Field label="API-ключ провайдера"><Input type="password" autoComplete="off" value={st.smsKey ?? ""} placeholder="Ключ из личного кабинета провайдера" onChange={(e) => patch((d) => ({ ...d, settings: { ...d.settings, smsKey: e.target.value } }))} /></Field>
          <div className="flex items-center justify-between rounded-lg border border-line p-3"><span className="text-sm">SMS включены</span><Toggle checked={st.smsOn} onChange={(v) => patch((d) => ({ ...d, settings: { ...d.settings, smsOn: v } }))} label="SMS" /></div>
          <Button variant="primary" onClick={() => toast("Настройки SMS сохранены", "success")}>Сохранить</Button></Card>
        <div className="lg:col-span-2"><NotifTable rows={sms} /></div>
      </div>
    </>
  );
}

/* ---------------- Broadcasts ---------------- */
/** Уникальная метка для id. Вызывается только из обработчиков событий, не во время рендера. */
const newStamp = () => Date.now();

export function BroadcastsPage() {
  const { db, patch, toast } = useApp();
  const [title, setTitle] = useState(""), [text, setText] = useState(""), [aud, setAud] = useState("all"), [cls, setCls] = useState(db.classes[0]?.id ?? ""), [ch, setCh] = useState("Telegram + SMS"), [later, setLater] = useState(false);
  const targets = useMemo<Student[]>(() => aud === "all" ? db.students : aud === "class" ? db.students.filter((s) => s.classId === cls) : aud === "debt" ? db.students.filter((s) => s.payStatus === "overdue") : db.students.filter((s) => s.guardians.some((g) => g.telegram)), [aud, cls, db.students]);
  const recipients = targets.reduce((a, s) => a + s.guardians.length, 0);
  const audLabel = aud === "all" ? "Все родители" : aud === "class" ? `Класс ${cls}` : aud === "debt" ? "Должники" : "Подключённые к Telegram";
  const send = useCallback(() => {
    if (!title.trim() || text.trim().length < 5) { toast("Заполните тему и текст сообщения", "error"); return; }
    const t = targets;
    const stamp = newStamp();
    const m: Mailing = { id: `M-${stamp}`, title, text, audience: audLabel, channel: ch, date: TODAY, recipients, delivered: 0, status: later ? "scheduled" : "sent" };
    patch((d) => ({ ...d, mailings: [m, ...d.mailings], notifications: later ? d.notifications : [...t.map((s, i) => ({ id: `N-${stamp}-${i}`, studentId: s.id, kind: "Сообщение администрации", channel: ch === "SMS" ? "sms" as const : "telegram" as const, date: TODAY, time: nowHM(), status: "pending" as const, to: primaryGuardian(s).phone, text })), ...d.notifications] }));
    toast(later ? "Рассылка запланирована" : "Рассылка отправлена", "success", `${num(recipients)} получателей · ${ch}`);
    setTitle(""); setText("");
  }, [title, text, targets, audLabel, ch, recipients, later, patch, toast]);
  const cols = useMemo<ColumnDef<Mailing>[]>(() => [
    { accessorKey: "title", header: "Рассылка", cell: ({ row: { original: m } }) => <div><p className="font-medium">{m.title}</p><p className="max-w-72 truncate text-xs text-ink3">{m.text}</p></div> },
    { accessorKey: "audience", header: "Аудитория", cell: ({ getValue }) => <Badge tone="brand">{String(getValue())}</Badge> }, { accessorKey: "channel", header: "Канал" },
    { accessorKey: "date", header: "Дата", cell: ({ getValue }) => fmtDate(String(getValue())) },
    { id: "d", header: "Доставлено", accessorFn: (m) => m.delivered, cell: ({ row: { original: m } }) => <span className="tnum">{m.delivered}/{m.recipients}</span> },
    { accessorKey: "status", header: "Статус", cell: ({ getValue }) => <Badge tone={getValue() === "sent" ? "ok" : "warn"} dot>{getValue() === "sent" ? "Отправлена" : "Запланирована"}</Badge> },
  ], []);
  return (
    <>
      <PageHeader title="Рассылки" sub="Сообщения родителям: все, по классам, должникам" />
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="space-y-4 p-5 lg:col-span-3"><p className="flex items-center gap-2 text-sm font-semibold"><Megaphone size={16} className="text-brand" />Новая рассылка</p>
          <Field label="Тема"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: Родительское собрание" /></Field>
          <div className="grid gap-4 sm:grid-cols-3"><Field label="Аудитория"><Select value={aud} onChange={(e) => setAud(e.target.value)}><option value="all">Все родители</option><option value="class">Конкретный класс</option><option value="debt">Должники</option><option value="tg">Подключённые к Telegram</option></Select></Field>
            {aud === "class" && <Field label="Класс"><Select value={cls} onChange={(e) => setCls(e.target.value)}>{db.classes.map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field>}
            <Field label="Канал"><Select value={ch} onChange={(e) => setCh(e.target.value)}>{["Telegram", "SMS", "Telegram + SMS"].map((c) => <option key={c}>{c}</option>)}</Select></Field></div>
          <Field label="Текст сообщения" hint={`${text.length} символов`}><Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Уважаемые родители!…" /></Field>
          <div className="flex flex-wrap gap-1.5">{TEMPLATES.slice(4).map(([t, x]) => <button key={t} onClick={() => { setText(x); if (!title) setTitle(t); }} className="rounded-full border border-line px-2.5 py-1 text-xs text-ink2 hover:bg-slate-50">{t}</button>)}</div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line2 pt-4"><label className="flex items-center gap-2 text-sm text-ink2"><Toggle checked={later} onChange={setLater} label="Отложить" />Отправить позже</label><div className="flex items-center gap-3"><span className="text-sm text-ink2">Получателей: <b className="tnum text-ink">{num(recipients)}</b></span><Button variant="primary" icon={Send} onClick={send}>{later ? "Запланировать" : "Отправить"}</Button></div></div></Card>
        <Card className="p-5 lg:col-span-2"><p className="mb-3 text-sm font-semibold">Превью в Telegram</p><div className="rounded-2xl bg-[#e7ebf0] p-3"><Bubble text={text || "Текст сообщения появится здесь…"} time={nowHM()} /></div><p className="mt-3 text-xs text-ink3">{aud === "debt" ? "Совет: для должников используйте SMS — доставка выше." : "Сообщение уйдёт основному и дополнительным контактам."}</p></Card>
      </div>
      <h2 className="mb-2 mt-6 text-[15px] font-semibold">История рассылок</h2>
      <DataTable data={db.mailings} columns={cols} pageSize={8} searchText={(m) => `${m.title} ${m.text} ${m.audience}`} exportName="rassylki" exportRow={(m) => ({ Тема: m.title, Аудитория: m.audience, Канал: m.channel, Дата: fmtDate(m.date), Получателей: m.recipients, Доставлено: m.delivered })} />
      <span className="hidden">{CardHeader.name}</span>
    </>
  );
}
