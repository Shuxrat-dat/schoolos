import { exportBackup, requireRole, restoreBackup } from "@/lib/server/db";
import { today } from "@/lib/logic";

export const dynamic = "force-dynamic";
const LEADERS = ["superadmin", "director"];

/** GET /api/backup — скачать полную резервную копию базы (главный администратор и директор). */
export async function GET(request: Request) {
  const u = await requireRole(request, LEADERS);
  if (u instanceof Response) return u;
  return new Response(JSON.stringify(await exportBackup()), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="schoolos-backup-${today()}.json"`, "Cache-Control": "no-store" },
  });
}

/** POST /api/backup — восстановить базу из резервной копии { db, extra }. */
export async function POST(request: Request) {
  const u = await requireRole(request, LEADERS);
  if (u instanceof Response) return u;
  let p: { db?: never; extra?: never };
  try { p = await request.json(); } catch { return Response.json({ error: "Некорректный файл" }, { status: 400 }); }
  const r = await restoreBackup(u, p);
  return r.error ? Response.json({ error: r.error }, { status: 400 }) : Response.json({ ok: true });
}
