"use client";
import { useState, type FormEvent } from "react";
import { Database, Eye, EyeOff, GraduationCap, KeyRound, Loader2, Sparkles } from "lucide-react";
import { useApp, passwordProblem } from "@/lib/store";
import { Button, Field, Input, Modal } from "./ui";

function PasswordInput({ value, onChange, autoComplete, id }: { value: string; onChange: (v: string) => void; autoComplete: string; id?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} className="pr-10" required />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Скрыть пароль" : "Показать пароль"} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink3 hover:text-ink">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  );
}

function Frame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-4 py-10">
      <div className="anim-up w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-white"><GraduationCap size={20} /></span><span className="font-serif text-2xl font-semibold">SchoolOS</span></div>
        <div className="rounded-xl border border-line bg-white p-6 shadow-[1px_2px_0_rgba(120,100,60,.08)]">
          <h1 className="pen-underline font-serif text-xl font-semibold">{title}</h1>
          <p className="mt-2 text-sm text-ink2">{sub}</p>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function LoginForm() {
  const { login, db } = useApp();
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    setErr(await login(email, pw));
    setBusy(false);
  };
  return (
    <Frame title="Вход в систему" sub={db.settings.school || "Система управления школой"}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="E-mail"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoFocus required /></Field>
        <Field label="Пароль"><PasswordInput value={pw} onChange={setPw} autoComplete="current-password" /></Field>
        {err && <p role="alert" className="rounded-lg bg-bad-50 px-3 py-2 text-sm text-bad">{err}</p>}
        <Button variant="primary" size="lg" className="w-full" disabled={busy || !email || !pw} type="submit">{busy ? <Loader2 size={16} className="animate-spin" /> : null}Войти</Button>
        <p className="text-center text-xs text-ink3">Забыли пароль? Обратитесь к администратору школы.</p>
      </form>
    </Frame>
  );
}

function SetupForm() {
  const { setupAdmin, db } = useApp();
  const [f, setF] = useState({ school: db.settings.school, name: "", email: "", pw: "", pw2: "", mode: "empty" as "empty" | "demo" });
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = !f.school.trim() ? "Укажите название школы" : !f.name.trim() ? "Укажите ФИО администратора" : !/^\S+@\S+\.\S+$/.test(f.email) ? "Некорректный e-mail" : passwordProblem(f.pw) ?? (f.pw !== f.pw2 ? "Пароли не совпадают" : null);
    if (problem) { setErr(problem); return; }
    setBusy(true); setErr(null);
    const e2 = await setupAdmin({ school: f.school.trim(), name: f.name.trim(), email: f.email, password: f.pw, mode: f.mode });
    if (e2) { setErr(e2); setBusy(false); }
  };
  return (
    <Frame title="Первичная настройка" sub="Создайте учётную запись главного администратора. Остальных пользователей он добавит в разделе «Пользователи и роли».">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Название школы"><Input value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })} /></Field>
        <Field label="ФИО администратора"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="E-mail (логин)"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="username" /></Field>
        <Field label="Пароль" hint="Не короче 8 символов, буквы и цифры"><PasswordInput value={f.pw} onChange={(v) => setF({ ...f, pw: v })} autoComplete="new-password" /></Field>
        <Field label="Повторите пароль"><PasswordInput value={f.pw2} onChange={(v) => setF({ ...f, pw2: v })} autoComplete="new-password" /></Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">С чего начать</legend>
          {([["empty", Database, "Чистая база", "Для работы: ученики, классы и сотрудники вносятся или загружаются из Excel"], ["demo", Sparkles, "Демонстрационные данные", "Для обучения персонала: вымышленная школа. Потом базу нужно будет начать заново"]] as const).map(([v, Ic, t, d]) => (
            <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition ${f.mode === v ? "border-brand bg-brand-50" : "border-line hover:bg-slate-50"}`}>
              <input type="radio" name="mode" value={v} checked={f.mode === v} onChange={() => setF({ ...f, mode: v })} className="mt-1 accent-[var(--color-brand)]" />
              <span><span className="flex items-center gap-1.5 font-medium"><Ic size={14} />{t}</span><span className="mt-0.5 block text-xs text-ink3">{d}</span></span>
            </label>
          ))}
        </fieldset>
        {err && <p role="alert" className="rounded-lg bg-bad-50 px-3 py-2 text-sm text-bad">{err}</p>}
        <Button variant="primary" size="lg" className="w-full" disabled={busy} type="submit">{busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}Создать и войти</Button>
      </form>
    </Frame>
  );
}

/** Экран до входа: мастер первого запуска (если паролей ещё нет ни у кого) или форма входа. */
export function AuthScreen() {
  const { needsSetup } = useApp();
  return needsSetup ? <SetupForm /> : <LoginForm />;
}

/** Смена собственного пароля. forced — первый вход с временным паролем, закрыть нельзя. */
export function ChangePasswordModal({ open, onClose, forced = false }: { open: boolean; onClose: () => void; forced?: boolean }) {
  const { me, changePassword, toast } = useApp();
  const [cur, setCur] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => {
    if (!me) return;
    const problem = passwordProblem(pw) ?? (pw !== pw2 ? "Пароли не совпадают" : pw === cur ? "Новый пароль должен отличаться от текущего" : null);
    if (problem) { setErr(problem); return; }
    setBusy(true);
    const e2 = await changePassword(cur, pw);
    if (e2) { setErr(e2); setBusy(false); return; }
    toast("Пароль изменён", "success");
    setCur(""); setPw(""); setPw2(""); setErr(null); setBusy(false); onClose();
  };
  return (
    <Modal open={open} onClose={forced ? () => {} : onClose} title={forced ? "Задайте новый пароль" : "Смена пароля"} sub={forced ? "Вы вошли с временным паролем, выданным администратором" : me?.email}
      footer={<>{!forced && <Button onClick={onClose}>Отмена</Button>}<Button variant="primary" disabled={busy || !cur || !pw} onClick={save}>Сохранить</Button></>}>
      <div className="space-y-4">
        <Field label={forced ? "Временный пароль" : "Текущий пароль"}><PasswordInput value={cur} onChange={setCur} autoComplete="current-password" /></Field>
        <Field label="Новый пароль" hint="Не короче 8 символов, буквы и цифры"><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" /></Field>
        <Field label="Повторите новый пароль"><PasswordInput value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
        {err && <p role="alert" className="rounded-lg bg-bad-50 px-3 py-2 text-sm text-bad">{err}</p>}
      </div>
    </Modal>
  );
}
