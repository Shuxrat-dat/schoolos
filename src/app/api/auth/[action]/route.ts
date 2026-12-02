import { clearCookie, dropSession, login, needsSetup, publicUser, schoolName, sessionCookie, setPassword, setup, userFromRequest } from "@/lib/server/db";

export const dynamic = "force-dynamic";

const ipOf = (r: Request) => r.headers.get("x-forwarded-for")?.split(",")[0].trim() || r.headers.get("x-real-ip") || "local";
const withCookie = (body: unknown, cookie: string, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Set-Cookie": cookie } });

/** GET /api/auth/status — нужна ли первичная настройка и кто вошёл. */
export async function GET(request: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action !== "status") return Response.json({ error: "Не найдено" }, { status: 404 });
  const u = await userFromRequest(request);
  return Response.json({ setup: await needsSetup(), school: await schoolName(), user: u ? publicUser(u) : null });
}

/** POST /api/auth/login | logout | setup | password */
export async function POST(request: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  let p: Record<string, unknown> = {};
  try { p = await request.json(); } catch { /* тело не обязательно (logout) */ }
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");

  if (action === "login") {
    const r = await login(str("email"), str("password"), ipOf(request));
    return r.token ? withCookie({ user: r.user }, sessionCookie(r.token)) : Response.json({ error: r.error }, { status: 401 });
  }
  if (action === "logout") {
    await dropSession(request);
    return withCookie({ ok: true }, clearCookie());
  }
  if (action === "setup") {
    const r = await setup({ school: str("school"), name: str("name"), email: str("email"), password: str("password"), mode: p.mode === "demo" ? "demo" : "empty" });
    return "token" in r && r.token ? withCookie({ user: r.user }, sessionCookie(r.token)) : Response.json({ error: r.error }, { status: 400 });
  }
  if (action === "password") {
    const u = await userFromRequest(request);
    if (!u) return Response.json({ error: "Требуется вход в систему" }, { status: 401 });
    const r = await setPassword(u, { userId: str("userId") || undefined, password: str("password"), current: str("current"), mustChange: p.mustChange !== false }, request);
    return r.error ? Response.json({ error: r.error }, { status: 400 }) : Response.json({ ok: true });
  }
  return Response.json({ error: "Не найдено" }, { status: 404 });
}
