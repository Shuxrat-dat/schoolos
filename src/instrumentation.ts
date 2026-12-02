/** Вызывается один раз при запуске сервера Next.js. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Резервный опрос терминалов Hikvision: догоняет проходы, пропущенные, пока сервер был выключен.
    const { startPoller } = await import("./lib/hik/poller");
    startPoller();
    // Сервер сам проводит события терминалов в базу (один раз, независимо от числа открытых браузеров) и меняет учётный день.
    const { startStateTicker } = await import("./lib/server/db");
    startStateTicker();
  }
}
