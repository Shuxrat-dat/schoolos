import type { NextRequest } from "next/server";
import { STAFF_ROLES, requireRole } from "@/lib/server/db";
import { eventsAfter } from "@/lib/hik/server";

/**
 * Приложение забирает новые проходы с терминалов: GET /api/hik/events?after=<последний полученный номер>.
 * GET /api/hik/events?stats=1 — только сводка: какие терминалы присылали события и когда.
 */
export async function GET(request: NextRequest) {
  const u = await requireRole(request, STAFF_ROLES); if (u instanceof Response) return u;
  const q = request.nextUrl.searchParams;
  const after = Number(q.get("after") ?? 0) || 0;
  const r = await eventsAfter(after, q.has("stats") ? 0 : 500);
  return Response.json(q.has("stats") ? { last: r.last, devices: r.devices } : r);
}
