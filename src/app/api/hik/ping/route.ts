import type { NextRequest } from "next/server";
import { STAFF_ROLES, requireRole } from "@/lib/server/db";
import { isPrivateIp } from "@/lib/hik/server";

/**
 * Проверка связи с терминалом: GET /api/hik/ping?ip=192.168.1.64.
 * Любой HTTP-ответ терминала (в том числе 401 «нужна авторизация») означает, что он в сети.
 */
export async function GET(request: NextRequest) {
  const u = await requireRole(request, STAFF_ROLES); if (u instanceof Response) return u;
  const ip = (request.nextUrl.searchParams.get("ip") ?? "").trim();
  if (!isPrivateIp(ip)) return Response.json({ ok: false, error: "Укажите IP-адрес локальной сети" }, { status: 400 });
  const started = Date.now();
  try {
    const r = await fetch(`http://${ip}/ISAPI/System/deviceInfo`, { signal: AbortSignal.timeout(2500), cache: "no-store" });
    return Response.json({ ok: true, status: r.status, ms: Date.now() - started });
  } catch {
    return Response.json({ ok: false, ms: Date.now() - started });
  }
}
