import { requireRole } from "@/lib/server/db";
import { botStatus, checkToken, linkChat, unlinkChat } from "@/lib/server/telegram";

export const dynamic = "force-dynamic";

/** Управление ботом — только руководители и администратор. */
const ROLES = ["superadmin", "director", "admin"];

/** GET /api/telegram — состояние бота, подключённые родители и заявки на подключение. */
export async function GET(request: Request) {
  const u = await requireRole(request, ROLES);
  if (u instanceof Response) return u;
  return Response.json(await botStatus());
}

/**
 * POST /api/telegram
 *   { action: "check", token }               — проверить токен у Telegram
 *   { action: "link", chatId, studentIds }   — подтвердить заявку / изменить детей родителя
 *   { action: "unlink", chatId }             — отключить родителя или отклонить заявку
 */
export async function POST(request: Request) {
  const u = await requireRole(request, ROLES);
  if (u instanceof Response) return u;
  let p: { action?: string; token?: string; chatId?: number; studentIds?: string[] } = {};
  try { p = await request.json(); } catch { return Response.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (p.action === "check") return Response.json(await checkToken(String(p.token ?? "")));
  const chatId = Number(p.chatId);
  if (!Number.isFinite(chatId)) return Response.json({ error: "Не указан чат" }, { status: 400 });
  if (p.action === "link") {
    const r = await linkChat(chatId, Array.isArray(p.studentIds) ? p.studentIds.map(String) : []);
    return Response.json(r, { status: "error" in r ? 400 : 200 });
  }
  if (p.action === "unlink") return Response.json(await unlinkChat(chatId));
  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
