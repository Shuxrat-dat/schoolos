import type { NextRequest } from "next/server";
import { GATE_ADMIN_ROLES, requireRole } from "@/lib/server/db";
import { listDevices, pollAll, removeDevice, saveDevice } from "@/lib/hik/poller";

/** Доступ к терминалам для резервного опроса. Пароли в ответах не возвращаются. */
export async function GET(request: Request) {
  const u = await requireRole(request, GATE_ADMIN_ROLES); if (u instanceof Response) return u;
  return Response.json({ devices: await listDevices() });
}

/** Сохранить логин/пароль терминала: { ip, user, pass?, enabled?, oldIp? }. Пустой pass — оставить прежний. */
export async function PUT(request: Request) {
  const u = await requireRole(request, GATE_ADMIN_ROLES); if (u instanceof Response) return u;
  try {
    const p = (await request.json()) as { ip: string; user: string; pass?: string; enabled?: boolean; oldIp?: string };
    return Response.json({ device: await saveDevice(p) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Ошибка сохранения" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const u = await requireRole(request, GATE_ADMIN_ROLES); if (u instanceof Response) return u;
  await removeDevice(request.nextUrl.searchParams.get("ip") ?? "");
  return Response.json({ ok: true });
}

/** Опросить терминалы сейчас: POST /api/hik/devices?ip=<IP> (без ip — все). */
export async function POST(request: NextRequest) {
  const u = await requireRole(request, GATE_ADMIN_ROLES); if (u instanceof Response) return u;
  const ip = request.nextUrl.searchParams.get("ip") ?? undefined;
  return Response.json({ devices: await pollAll(ip) });
}
