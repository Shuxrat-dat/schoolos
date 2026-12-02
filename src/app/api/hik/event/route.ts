import { extractPayloads, ingest } from "@/lib/hik/server";

/**
 * Адрес для терминалов Hikvision: «Настройки сети → HTTP Listening (Прослушивание HTTP)».
 * Укажите IP этого компьютера, порт приложения и путь /api/hik/event.
 * Если задан HIK_PUSH_KEY, добавьте к пути ?key=<значение>.
 */
export async function POST(request: Request) {
  const key = process.env.HIK_PUSH_KEY;
  if (key && new URL(request.url).searchParams.get("key") !== key) return new Response("forbidden", { status: 403 });
  const body = await request.text();
  const ct = request.headers.get("content-type") ?? "";
  const remote = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().replace(/^::ffff:/, "");
  const r = await ingest(extractPayloads(body, ct), remote);
  // Терминал ждёт быстрый ответ 200, иначе повторяет отправку.
  return Response.json({ ok: true, ...r });
}

/** Проверка из браузера или с терминала, что адрес доступен. */
export async function GET() {
  return Response.json({ ok: true, service: "schoolos-hik" });
}
