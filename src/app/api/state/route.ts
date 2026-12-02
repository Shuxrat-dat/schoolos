import type { NextRequest } from "next/server";
import type { Op } from "@/lib/sync";
import { applyClientOps, initExtra, mem, needsSetup, publicUser, userFromRequest, viewFor } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/state?since=<версия> — данные школы для вошедшего пользователя (с учётом роли).
 * Если версия на сервере не новее since — ответ 204 без тела (браузер опрашивает каждые 3 секунды).
 */
export async function GET(request: NextRequest) {
  if (await needsSetup()) return Response.json({ setup: true }, { status: 409 });
  const u = await userFromRequest(request);
  if (!u) return Response.json({ error: "Требуется вход в систему" }, { status: 401 });
  const m = await mem();
  const since = Number(request.nextUrl.searchParams.get("since") ?? -1);
  if (since >= m.st.version) return new Response(null, { status: 204 });
  const v = viewFor(u, m.st);
  return Response.json({ version: m.st.version, mode: m.st.mode, me: publicUser(u), db: v.db, extra: v.extra });
}

/** POST /api/state { target: "db" | "extra", ops } — изменения от браузера; { target: "extra", init } — первичные данные модулей. */
export async function POST(request: Request) {
  const u = await userFromRequest(request);
  if (!u) return Response.json({ error: "Требуется вход в систему" }, { status: 401 });
  let p: { target?: string; ops?: Op[]; init?: Record<string, unknown> };
  try { p = await request.json(); } catch { return Response.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (p.target !== "db" && p.target !== "extra") return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  if (p.init && p.target === "extra") await initExtra(u, p.init);
  const version = Array.isArray(p.ops) ? await applyClientOps(u, p.target, p.ops) : (await mem()).st.version;
  return Response.json({ version });
}
