import { requireRole, STAFF_ROLES } from "@/lib/server/db";
import { assistantStep, checkGeminiKey } from "@/lib/server/assistant";

export const dynamic = "force-dynamic";

/**
 * POST /api/assistant
 *   { contents }             — шаг диалога с Gemini (сотрудники школы)
 *   { action: "check", key } — проверить ключ Gemini перед сохранением (руководители)
 */
export async function POST(request: Request) {
  let p: { contents?: unknown[]; action?: string; key?: string } = {};
  try { p = await request.json(); } catch { return Response.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (p.action === "check") {
    const u = await requireRole(request, ["superadmin", "director"]);
    if (u instanceof Response) return u;
    return Response.json(await checkGeminiKey(String(p.key ?? "")));
  }
  const u = await requireRole(request, STAFF_ROLES);
  if (u instanceof Response) return u;
  if (!Array.isArray(p.contents) || !p.contents.length) return Response.json({ error: "Пустой запрос" }, { status: 400 });
  const r = await assistantStep(u, p.contents);
  return Response.json(r, { status: "error" in r ? (r.error === "no-key" ? 409 : 502) : 200 });
}
