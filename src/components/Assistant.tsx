"use client";
/**
 * ИИ-помощник: аватар-робот в меню и панель чата.
 * Быстрый путь — мгновенный поиск по базе прямо при вводе (без ИИ). Вопросы и команды уходят в Gemini
 * через сервер (/api/assistant); инструменты (поиск, открыть, добавить ученика) выполняются здесь, в браузере.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowUp, ExternalLink, KeyRound, Mic, School, Square, Trash2, UserPlus, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { ACCESS } from "@/lib/app";
import { findClassId, runTool, searchPages, searchStudents, type AgentCard } from "@/lib/agentTools";
import { Avatar, Badge, Button } from "./ui";
import { cn } from "@/lib/utils";

/* ---------- робот ---------- */
export type BotMood = "idle" | "listening" | "thinking";
export function RobotAvatar({ size = 44, mood = "idle" }: { size?: number; mood?: BotMood }) {
  return (
    <span className={cn("bot relative inline-grid shrink-0 place-items-center rounded-full", `bot-${mood}`)} style={{ width: size, height: size }}>
      <span className="bot-ring absolute inset-0 rounded-full" />
      {mood === "listening" && <><span className="bot-wave absolute inset-0 rounded-full" /><span className="bot-wave bot-wave-2 absolute inset-0 rounded-full" /></>}
      <span className="absolute inset-[2px] rounded-full bg-gradient-to-br from-brand to-brand-600" />
      <svg viewBox="0 0 64 64" className="bot-body relative" style={{ width: size * 0.72, height: size * 0.72 }} aria-hidden>
        <line x1="32" y1="8" x2="32" y2="15" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        <circle className="bot-antenna" cx="32" cy="7" r="3.5" fill="#ffe27a" />
        <rect x="9" y="27" width="5" height="12" rx="2.5" fill="#fff" opacity=".85" />
        <rect x="50" y="27" width="5" height="12" rx="2.5" fill="#fff" opacity=".85" />
        <rect x="13" y="15" width="38" height="33" rx="12" fill="#fff" />
        <rect x="18" y="21" width="28" height="18" rx="8" fill="#1f2722" />
        <g className="bot-eyes"><rect className="bot-eye" x="23" y="26" width="6" height="8" rx="3" fill="#7dfcc6" /><rect className="bot-eye" x="35" y="26" width="6" height="8" rx="3" fill="#7dfcc6" /></g>
        <path d="M27 43.5q5 3 10 0" stroke="#1f2722" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Кнопка помощника внизу бокового меню. */
export function AssistantDock({ collapsed, onOpen }: { collapsed: boolean; onOpen: () => void }) {
  if (collapsed) return <button onClick={onOpen} aria-label="ИИ-помощник" title="ИИ-помощник" className="mx-auto mb-2 grid place-items-center rounded-full transition hover:scale-105"><RobotAvatar size={42} /></button>;
  return (
    <button onClick={onOpen} className="group mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-white p-2.5 text-left shadow-sm transition hover:border-brand/40 hover:shadow-md active:scale-[.98]">
      <RobotAvatar size={44} />
      <span className="min-w-0 flex-1 leading-tight"><span className="block text-[14px] font-bold text-ink">ИИ-помощник</span><span className="block truncate text-[12px] text-ink2">Спросите или скажите</span></span>
      <Mic size={16} className="shrink-0 text-brand opacity-60 transition group-hover:opacity-100" />
    </button>
  );
}

/* ---------- голос ---------- */
interface SpeechRec { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* ---------- чат ---------- */
type Part = Record<string, unknown>;
interface Content { role: "user" | "model"; parts: Part[] }
interface Msg { id: number; who: "me" | "bot"; text?: string; cards?: AgentCard[]; error?: boolean }

/** **жирный** → <b>, остальное как есть (модели иногда отвечают в markdown). */
function Rich({ text }: { text: string }) {
  const clean = text.replace(/^#+\s*/gm, "").replace(/^\s*[*-]\s+/gm, "• ");
  return <p className="whitespace-pre-line">{clean.split(/(\*\*[^*]+\*\*)/g).map((t, i) => (t.startsWith("**") ? <b key={i}>{t.slice(2, -2)}</b> : t))}</p>;
}

export function AssistantPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, role, patch, toast, lang } = useApp();
  const router = useRouter();
  const allowed = ACCESS[role];
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<BotMood>("idle");
  const [noKey, setNoKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [voiceHint, setVoiceHint] = useState("");
  const history = useRef<Content[]>([]);
  const rec = useRef<SpeechRec | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);
  const dbRef = useRef(db);
  useEffect(() => { dbRef.current = db; }, [db]);
  const leader = role === "superadmin" || role === "director";
  const say = useCallback((m: Omit<Msg, "id">) => setMsgs((x) => [...x, { ...m, id: ++seq.current }]), []);

  useEffect(() => { if (open) { const t = setTimeout(() => input.current?.focus(), 120); return () => clearTimeout(t); } }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);

  const go = useCallback((path: string) => { router.push(path); if (window.innerWidth < 640) onClose(); }, [router, onClose]);

  /* ---------- мгновенный поиск (без ИИ) ---------- */
  const quick = useMemo(() => {
    const q = text.trim();
    if (q.length < 2 || busy) return null;
    const cls = /^\d{1,2}\s*[-–]?\s*[a-zа-яё]?$/i.test(q) ? findClassId(db, q) : undefined;
    const students = allowed.includes("/students") ? searchStudents(db, q, undefined, 5) : [];
    const pages = searchPages(q, allowed);
    return students.length || pages.length || cls ? { students, pages, cls } : null;
  }, [text, db, allowed, busy]);

  /* ---------- диалог с Gemini ---------- */
  const ask = useCallback(async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    setText(""); setBusy(true); setMood("thinking");
    say({ who: "me", text: q });
    history.current = [...history.current, { role: "user", parts: [{ text: q }] }];
    try {
      for (let step = 0; step < 6; step++) {
        const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: history.current }) });
        const j = await r.json().catch(() => ({})) as { error?: string; content?: Content };
        if (j.error === "no-key") { setNoKey(true); history.current = history.current.slice(0, -1); break; }
        if (!r.ok || !j.content) { say({ who: "bot", text: j.error || "Помощник недоступен. Проверьте интернет на компьютере-сервере.", error: true }); history.current = history.current.slice(0, -1); break; }
        history.current = [...history.current, j.content];
        const calls = j.content.parts.filter((p) => p.functionCall).map((p) => p.functionCall as { name: string; args?: Record<string, unknown> });
        const words = j.content.parts.filter((p) => typeof p.text === "string" && !p.thought).map((p) => String(p.text)).join("").trim();
        if (!calls.length) { say({ who: "bot", text: words || "Готово." }); break; }
        const cards: AgentCard[] = [];
        const responses: Part[] = [];
        let nav = "";
        for (const c of calls) {
          const res = runTool(c.name, c.args ?? {}, dbRef.current, allowed);
          if (res.card) cards.push(res.card);
          if (res.navigate) nav = res.navigate;
          responses.push({ functionResponse: { name: c.name, response: res.data } });
        }
        if (words || cards.length) say({ who: "bot", text: words || undefined, cards });
        if (nav) go(nav);
        history.current = [...history.current, { role: "user", parts: responses }];
      }
    } catch {
      say({ who: "bot", text: "Нет связи с сервером школы.", error: true });
    } finally { setBusy(false); setMood("idle"); }
  }, [busy, allowed, go, say]);

  /* ---------- голосовой ввод ---------- */
  const listen = () => {
    if (mood === "listening") { rec.current?.stop(); return; }
    const C = speechCtor();
    if (!C || !window.isSecureContext) {
      setVoiceHint(!C ? "Этот браузер не умеет распознавать речь. Откройте программу в Google Chrome или нажмите микрофон на клавиатуре телефона." : "Браузер разрешает микрофон только на компьютере-сервере (адрес localhost) или по HTTPS. На телефоне нажмите микрофон на клавиатуре — текст появится в поле.");
      input.current?.focus();
      return;
    }
    const r = new C();
    r.lang = lang === "uz" ? "uz-UZ" : "ru-RU"; r.interimResults = true; r.continuous = false;
    let final = "";
    r.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) final = t; } setText(t); };
    r.onerror = (e) => { setMood("idle"); if (e.error === "not-allowed") setVoiceHint("Разрешите доступ к микрофону в настройках браузера (значок слева от адреса)."); };
    r.onend = () => { setMood("idle"); rec.current = null; if (final.trim()) void ask(final); };
    rec.current = r; setVoiceHint(""); setMood("listening");
    try { r.start(); } catch { setMood("idle"); }
  };

  const saveKey = async () => {
    const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check", key: keyInput }) });
    const j = await r.json().catch(() => ({})) as { ok?: boolean; error?: string; model?: string };
    if (!j.ok) { toast("Ключ не подошёл", "error", j.error); return; }
    patch((d) => ({ ...d, settings: { ...d.settings, geminiKey: keyInput.trim(), geminiModel: j.model } }));
    setKeyInput(""); setNoKey(false);
    toast("ИИ-помощник подключён", "success", `Модель ${j.model}`);
  };

  const addDraft = (c: Extract<AgentCard, { kind: "draft" }>) => {
    patch((d) => ({ ...d, classes: c.newClass && !d.classes.some((x) => x.id === c.newClass!.id) ? [...d.classes, c.newClass].sort((a, b) => a.grade - b.grade || a.id.localeCompare(b.id)) : d.classes, students: [c.student, ...d.students] }));
    toast(`Ученик добавлен: ${c.student.last} ${c.student.first}`, "success", c.student.classId);
    say({ who: "bot", text: `✅ ${c.student.last} ${c.student.first} записан(а) в ${c.student.classId}.`, cards: [{ kind: "nav", path: `/students/${c.student.id}`, label: "Открыть карточку" }] });
    history.current = [...history.current, { role: "user", parts: [{ text: `(Пользователь подтвердил: ученик ${c.student.fullName} добавлен, ID ${c.student.id}.)` }] }, { role: "model", parts: [{ text: "Принято." }] }];
  };

  const chips = ["Сводка на сегодня", "Кто сегодня не пришёл?", "Должники", "Запиши ученика ", "Как загрузить расписание?"];

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[55] sm:inset-auto sm:bottom-0 sm:right-0 sm:top-0" role="dialog" aria-label="ИИ-помощник">
      <div className="anim-fade absolute inset-0 bg-[#1f2722]/30 sm:hidden" onClick={onClose} />
      <div className="anim-slide absolute inset-0 flex flex-col bg-white shadow-[0_0_48px_rgba(31,39,34,.18)] sm:relative sm:h-full sm:w-[420px] sm:border-l sm:border-line">
        <div className="flex items-center gap-3 border-b border-line px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
          <RobotAvatar size={40} mood={mood} />
          <div className="min-w-0 flex-1 leading-tight"><p className="font-bold text-ink">ИИ-помощник</p><p className="truncate text-xs text-ink3">{mood === "listening" ? "Слушаю…" : mood === "thinking" ? "Думаю…" : "Найду, запишу, подскажу"}</p></div>
          {msgs.length > 0 && <button onClick={() => { setMsgs([]); history.current = []; }} aria-label="Очистить чат" title="Очистить чат" className="grid h-10 w-10 place-items-center rounded-xl text-ink3 hover:bg-slate-100"><Trash2 size={17} /></button>}
          <button onClick={onClose} aria-label="Закрыть" className="grid h-10 w-10 place-items-center rounded-xl text-ink3 hover:bg-slate-100"><X size={19} /></button>
        </div>

        <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
          {msgs.length === 0 && !noKey && (
            <div className="pt-2 text-center">
              <div className="mx-auto w-fit"><RobotAvatar size={72} mood={mood} /></div>
              <p className="mt-3 text-[15px] font-semibold text-ink">Здравствуйте! Чем помочь?</p>
              <p className="mx-auto mt-1 max-w-72 text-sm text-ink2">Напишите или скажите голосом: «Найди Алиева», «Открой 5-А», «Запиши ученика Каримов Азиз в 3-Б, мама Нигора, 90 123 45 67».</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">{chips.map((c) => <button key={c} onClick={() => { if (c.endsWith(" ")) { setText(c); input.current?.focus(); } else void ask(c); }} className="rounded-full border border-line bg-white px-3 py-2 text-[13px] text-ink2 transition hover:border-brand/40 hover:bg-brand-50 hover:text-brand">{c.trim()}</button>)}</div>
            </div>
          )}
          {msgs.map((m) => (
            <div key={m.id} className={cn("flex", m.who === "me" ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[90%] space-y-2 text-[14px] leading-snug", m.who === "me" ? "rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-white" : "min-w-0 flex-1 text-ink")}>
                {m.text && (m.who === "me" ? <p className="whitespace-pre-line">{m.text}</p> : <div className={cn("w-fit max-w-full rounded-2xl rounded-bl-md px-3.5 py-2", m.error ? "bg-bad-50 text-bad" : "bg-slate-100")}><Rich text={m.text} /></div>)}
                {m.cards?.map((c, i) => <CardView key={i} c={c} go={go} onAdd={addDraft} />)}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-1.5 px-1 text-ink3"><span className="bot-dot" /><span className="bot-dot [animation-delay:.15s]" /><span className="bot-dot [animation-delay:.3s]" /></div>}
          {noKey && (
            <div className="rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-ink"><KeyRound size={16} />ИИ ещё не подключён</p>
              {leader ? <>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink2"><li>Откройте <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-medium text-brand underline">aistudio.google.com/apikey</a> и войдите в Google-аккаунт школы.</li><li>Нажмите «Create API key» — ключ бесплатный.</li><li>Вставьте ключ сюда.</li></ol>
                <div className="mt-3 flex gap-2"><input value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="AIza…" type="password" autoComplete="off" className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm focus:border-brand focus:outline-none" /><Button variant="primary" disabled={keyInput.trim().length < 20} onClick={saveKey}>Подключить</Button></div>
                <p className="mt-2 text-xs text-ink3">С бесплатным ключом Google может использовать запросы для улучшения своих моделей. Помощник отправляет только то, что нужно для ответа (имена, классы), без паролей.</p>
              </> : <p className="mt-1 text-ink2">Попросите директора подключить ключ Gemini. Поиск по ученикам, классам и разделам работает и без него — просто начните печатать.</p>}
            </div>
          )}
        </div>

        {quick && (
          <div className="max-h-[40%] overflow-y-auto border-t border-line bg-slate-50/70 p-2">
            <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink3">Сразу найдено</p>
            {quick.cls && <button onClick={() => go(`/classes/${quick.cls}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white"><span className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-brand"><School size={15} /></span><span className="font-medium">Класс {quick.cls}</span></button>}
            {quick.students.map((s) => <button key={s.id} onClick={() => go(`/students/${s.id}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white"><Avatar name={`${s.last} ${s.first}`} size={32} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.last} {s.first}</span><span className="block text-xs text-ink3">{s.classId}</span></span></button>)}
            {quick.pages.map((p) => <button key={p.href} onClick={() => go(p.href)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-ink2"><p.icon size={15} /></span><span className="font-medium">{p.ru}</span></button>)}
            <p className="px-2 pt-1 text-[11px] text-ink3">Enter — спросить у ИИ</p>
          </div>
        )}

        <div className="border-t border-line p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {voiceHint && <p className="mb-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky">{voiceHint}</p>}
          <div className="flex items-end gap-2">
            <button onClick={listen} aria-label={mood === "listening" ? "Остановить" : "Сказать голосом"} title="Сказать голосом"
              className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full transition", mood === "listening" ? "bg-bad text-white shadow-lg shadow-bad/30" : "bg-brand-50 text-brand hover:bg-brand-100")}>
              {mood === "listening" ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
            </button>
            <textarea ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text); } }}
              placeholder={mood === "listening" ? "Говорите…" : "Спросите или найдите…"}
              className="max-h-32 min-h-12 flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[15px] leading-snug focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15" />
            <button onClick={() => void ask(text)} disabled={!text.trim() || busy} aria-label="Отправить" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-40"><ArrowUp size={20} /></button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function CardView({ c, go, onAdd }: { c: AgentCard; go: (p: string) => void; onAdd: (c: Extract<AgentCard, { kind: "draft" }>) => void }) {
  const [done, setDone] = useState(false);
  if (c.kind === "students") return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <p className="border-b border-line2 px-3 py-2 text-xs font-semibold text-ink3">{c.title}</p>
      {c.items.map((s) => <button key={s.id} onClick={() => go(`/students/${s.id}`)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"><Avatar name={s.name} size={30} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block truncate text-xs text-ink3">{s.classId}{s.note ? ` · ${s.note}` : ""}</span></span></button>)}
    </div>
  );
  if (c.kind === "class") return (
    <button onClick={() => go(`/classes/${c.classId}`)} className="w-full rounded-2xl border border-line bg-white p-3 text-left hover:bg-slate-50">
      <p className="flex items-center gap-2 font-semibold"><School size={16} className="text-brand" />Класс {c.classId}<ExternalLink size={13} className="ml-auto text-ink3" /></p>
      <p className="mt-1 text-sm text-ink2">Кл. руководитель: {c.teacher}</p>
      <div className="mt-2 flex flex-wrap gap-1.5"><Badge tone="brand">{c.total} учеников</Badge><Badge tone="ok">в школе {c.present}</Badge>{c.debtors > 0 && <Badge tone="bad">должников {c.debtors}</Badge>}</div>
    </button>
  );
  if (c.kind === "nav") return <button onClick={() => go(c.path)} className="flex w-full items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-left text-sm font-medium text-brand hover:bg-brand-100"><ExternalLink size={14} />{c.label}</button>;
  if (c.kind === "lines") return <div className="rounded-2xl border border-line bg-white p-3"><p className="mb-1 text-xs font-semibold text-ink3">{c.title}</p>{c.lines.map((l, i) => <p key={i} className="text-sm">{l}</p>)}</div>;
  const s = c.student, g = s.guardians[0];
  return (
    <div className="rounded-2xl border-2 border-brand/30 bg-white p-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand"><UserPlus size={16} />Новый ученик</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-ink3">ФИО</dt><dd className="font-medium">{s.fullName}</dd>
        <dt className="text-ink3">Класс</dt><dd>{s.classId}{c.newClass && <span className="ml-1 text-xs text-warn">(новый класс)</span>}</dd>
        {s.birth && <><dt className="text-ink3">Рождение</dt><dd>{s.birth.split("-").reverse().join(".")}</dd></>}
        {g?.name && <><dt className="text-ink3">Родитель</dt><dd>{g.name}{g.relation ? `, ${g.relation.toLowerCase()}` : ""}</dd></>}
        {g?.phone && <><dt className="text-ink3">Телефон</dt><dd>{g.phone}</dd></>}
        <dt className="text-ink3">Обучение</dt><dd>{s.tuition.toLocaleString("ru-RU")} сум/мес</dd>
      </dl>
      {c.problems.length > 0 && <p className="mt-2 text-xs text-warn">Можно дополнить позже: {c.problems.join("; ")}.</p>}
      {done ? <p className="mt-3 text-sm font-medium text-ok">✅ Добавлен</p> : <div className="mt-3 flex gap-2"><Button variant="primary" icon={UserPlus} className="flex-1" onClick={() => { setDone(true); onAdd(c); }}>Добавить</Button></div>}
    </div>
  );
}
