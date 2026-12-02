/**
 * Тексты и ответы Telegram-бота родителей. Чистый модуль (без Node.js и React):
 * его использует сервер бота (lib/server/telegram.ts) и превью бота на странице «Telegram-бот»,
 * поэтому превью показывает ровно то, что увидит родитель.
 */
import type { DB, Student } from "./types";
import { LATE_AFTER, periodCost, remaining, today } from "./logic";
import { SLOT_TIMES } from "./seed";

export type Lang = "ru" | "uz";

/* ---------- тексты (русский и узбекский) ---------- */
export const BTN = {
  ru: { where: "📍 Где ребёнок", sched: "📅 Расписание", grades: "⭐ Оценки", hw: "📚 Домашнее задание", pay: "💳 Оплата", food: "🍽 Питание", att: "📊 Посещаемость", school: "📞 Связь со школой", lang: "🌐 O‘zbekcha", connect: "📱 ПОДКЛЮЧИТЬСЯ" },
  uz: { where: "📍 Farzandim qayerda", sched: "📅 Dars jadvali", grades: "⭐ Baholar", hw: "📚 Uy vazifasi", pay: "💳 To‘lov", food: "🍽 Ovqatlanish", att: "📊 Davomat", school: "📞 Maktab bilan aloqa", lang: "🌐 Русский", connect: "📱 ULANISH" },
};
export type BtnKey = keyof typeof BTN.ru;
export const T = {
  ru: {
    hello: (school: string) => `Здравствуйте! 👋\nЭто бот школы «${school}».\n\nЧтобы видеть информацию о своём ребёнке, нажмите большую кнопку внизу экрана 👇\n\n«${BTN.ru.connect}»\n\nПотом нажмите «Поделиться» или «OK».`,
    ownContact: "Пожалуйста, нажмите кнопку внизу экрана — она отправит именно ваш номер 👇",
    linked: (kids: string) => `✅ Готово! Вы подключены.\n\nВаши дети:\n${kids}\n\nТеперь нажимайте кнопки внизу экрана 👇\nКогда ребёнок придёт в школу или уйдёт из неё, бот сам пришлёт сообщение.`,
    notFound: (phone: string) => `Ваш номер ${phone} пока не найден в списке школы.\n\n🙏 Мы передали заявку администратору школы. Когда он подтвердит, бот сам напишет вам — ничего больше нажимать не нужно.`,
    useButtons: "Нажмите на нужную кнопку внизу экрана 👇",
    noKids: "К вашему номеру пока не привязан ни один ученик. Обратитесь в школу.",
    approved: (kids: string) => `✅ Школа подтвердила подключение!\n\nВаши дети:\n${kids}\n\nНажимайте кнопки внизу экрана 👇`,
    unlinked: "Подключение к боту школы отключено администратором. Чтобы подключиться снова, нажмите /start.",
  },
  uz: {
    hello: (school: string) => `Assalomu alaykum! 👋\nBu «${school}» maktabining boti.\n\nFarzandingiz haqidagi ma’lumotlarni ko‘rish uchun ekranning pastidagi katta tugmani bosing 👇\n\n«${BTN.uz.connect}»\n\nKeyin «Ulashish» yoki «OK» ni bosing.`,
    ownContact: "Iltimos, ekran pastidagi tugmani bosing — u aynan sizning raqamingizni yuboradi 👇",
    linked: (kids: string) => `✅ Tayyor! Siz ulandingiz.\n\nFarzandlaringiz:\n${kids}\n\nEndi ekran pastidagi tugmalarni bosing 👇\nFarzandingiz maktabga kelganda yoki ketganda bot o‘zi xabar yuboradi.`,
    notFound: (phone: string) => `Sizning raqamingiz ${phone} maktab ro‘yxatida hali topilmadi.\n\n🙏 So‘rovingiz maktab ma’muriyatiga yuborildi. Tasdiqlangach, bot sizga o‘zi yozadi — boshqa hech narsa bosish shart emas.`,
    useButtons: "Ekran pastidagi kerakli tugmani bosing 👇",
    noKids: "Raqamingizga hali birorta o‘quvchi biriktirilmagan. Maktabga murojaat qiling.",
    approved: (kids: string) => `✅ Maktab ulanishni tasdiqladi!\n\nFarzandlaringiz:\n${kids}\n\nEkran pastidagi tugmalarni bosing 👇`,
    unlinked: "Maktab boti bilan ulanish ma’mur tomonidan o‘chirildi. Qayta ulanish uchun /start ni bosing.",
  },
};
const DOW_RU = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const DOW_UZ = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
const fmt = (iso: string) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : iso || "—");
const money = (n: number) => `${Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ")} so‘m`;
export const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/* ---------- ответы на кнопки ---------- */
export const kidLine = (s: Student) => `👦 ${s.last} ${s.first} — ${s.classId}`;

/** Текст ответа на кнопку меню — для всех детей родителя сразу (ничего выбирать не нужно). */
export function answer(key: BtnKey, l: Lang, db: DB, extra: Record<string, unknown> | null, kids: Student[]): string {
  const ru = l === "ru";
  const cash = (n: number) => money(n).replace("so‘m", ru ? "сум" : "so‘m");
  const T0 = today();
  const blocks = kids.map((s) => {
    switch (key) {
      case "where": {
        const t = s.today;
        const dow = new Date().getDay();
        let st: string;
        if (t.state === "in") st = ru ? `✅ В школе. Пришёл в ${t.inAt}${t.late ? " (опоздал)" : ""}.` : `✅ Maktabda. ${t.inAt} da keldi${t.late ? " (kechikdi)" : ""}.`;
        else if (t.state === "out") st = ru ? `🏠 Ушёл из школы в ${t.outAt}.\nПришёл утром в ${t.inAt ?? "—"}.` : `🏠 Maktabdan ${t.outAt} da ketdi.\nErtalab ${t.inAt ?? "—"} da kelgan.`;
        else if (dow === 0 || dow === 6) st = ru ? "Сегодня выходной." : "Bugun dam olish kuni.";
        else st = ru ? `❗ Сегодня в школу ещё не приходил${t.excused ? " (уважительная причина)" : ""}.` : `❗ Bugun maktabga hali kelmadi${t.excused ? " (sababli)" : ""}.`;
        const ev = db.events.filter((e) => e.studentId === s.id && e.date === T0).slice(0, 6).reverse();
        const log = ev.length ? "\n\n" + (ru ? "Сегодня через турникет:" : "Bugun turniketdan:") + "\n" + ev.map((e) => `${e.type === "in" ? "➡️" : "⬅️"} ${e.time.slice(0, 5)} ${e.type === "in" ? (ru ? "вход" : "kirish") : (ru ? "выход" : "chiqish")}`).join("\n") : "";
        return `${kidLine(s)}\n${st}${log}`;
      }
      case "sched": {
        const real = new Date().getDay();
        const lessons = (d: number) => db.schedule.filter((x) => x.classId === s.classId && x.day === d).sort((a, b) => a.slot - b.slot);
        // После последнего урока и в выходные показываем следующий учебный день.
        let dow = real, label = ru ? "Сегодня" : "Bugun";
        const last = lessons(real).at(-1);
        if (real === 0 || real === 6 || (last && nowHM() > SLOT_TIMES[last.slot])) {
          dow = real >= 5 || real === 0 ? 1 : real + 1;
          label = dow === 1 && real !== 0 ? (ru ? "В понедельник" : "Dushanba kuni") : (ru ? "Завтра" : "Ertaga");
        }
        const list = lessons(dow);
        if (!list.length) return `${kidLine(s)}\n${ru ? "Расписание пока не заполнено." : "Dars jadvali hali kiritilmagan."}`;
        const lines = list.map((x) => {
          const sub = db.subjects.find((q) => q.id === x.subjectId)?.name ?? "—";
          const tch = db.teachers.find((q) => q.id === x.teacherId)?.name.split(" ").slice(0, 2).join(" ") ?? "";
          return `${x.slot + 1}) ${SLOT_TIMES[x.slot]} — ${sub}${x.room ? `, ${ru ? "каб." : "xona"} ${x.room}` : ""}${tch ? ` (${tch})` : ""}${x.substituted ? (ru ? " ⚠️ замена" : " ⚠️ almashtirish") : ""}`;
        });
        return `${kidLine(s)}\n${label} (${(ru ? DOW_RU : DOW_UZ)[dow]}):\n${lines.join("\n")}`;
      }
      case "grades": {
        const bySub = new Map<string, number[]>();
        for (const [k, v] of Object.entries(db.grades)) {
          const [cls, sub, sid, idx] = k.split("|");
          if (sid !== s.id || cls !== s.classId || !v) continue;
          const arr = bySub.get(sub) ?? []; arr[Number(idx)] = v; bySub.set(sub, arr);
        }
        if (!bySub.size) return `${kidLine(s)}\n${ru ? "Оценок пока нет." : "Hozircha baholar yo‘q."}`;
        const rows = [...bySub.entries()].map(([sub, arr]) => {
          const vals = arr.filter(Boolean);
          const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
          return `• ${db.subjects.find((q) => q.id === sub)?.name ?? sub}: ${vals.join(" ")}  (${ru ? "средний" : "o‘rtacha"} ${avg.toFixed(1)})`;
        });
        return `${kidLine(s)}\n${ru ? "Последние оценки:" : "Oxirgi baholar:"}\n${rows.join("\n")}`;
      }
      case "hw": {
        const list = db.homework.filter((h) => h.classId === s.classId && h.status !== "checked" && h.due >= T0).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 10);
        if (!list.length) return `${kidLine(s)}\n${ru ? "Заданий на ближайшие дни нет." : "Yaqin kunlarga vazifa yo‘q."}`;
        return `${kidLine(s)}\n` + list.map((h) => `📌 ${db.subjects.find((q) => q.id === h.subjectId)?.name ?? ""}: ${h.title}\n    ${ru ? "сдать до" : "muddati"} ${fmt(h.due)}`).join("\n");
      }
      case "pay": {
        const left = remaining(s);
        const per = s.billing === "quarterly" ? (ru ? "квартал" : "chorak") : s.billing === "yearly" ? (ru ? "год" : "yil") : (ru ? "месяц" : "oy");
        const lastTx = db.txns.filter((t) => t.studentId === s.id && t.kind !== "refund").sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
        const lines = [
          `${ru ? "Стоимость обучения" : "O‘qish narxi"}: ${cash(periodCost(s))} / ${per}`,
          `${ru ? "Оплачено за этот период" : "Shu davr uchun to‘langan"}: ${cash(s.paid)}`,
          left > 0 ? `❗ ${ru ? "Осталось оплатить" : "To‘lash kerak"}: ${cash(left)}${s.nextPay ? ` (${ru ? "до" : "muddati"} ${fmt(s.nextPay)})` : ""}` : `✅ ${ru ? "Долга нет" : "Qarz yo‘q"}`,
          lastTx ? `${ru ? "Последний платёж" : "Oxirgi to‘lov"}: ${cash(lastTx.amount)}, ${fmt(lastTx.date)}` : "",
          s.discount ? `${ru ? "Скидка" : "Chegirma"}: ${s.discount}%` : "",
        ].filter(Boolean);
        return `${kidLine(s)}\n${lines.join("\n")}`;
      }
      case "food": {
        const plan = s.mealPlan === "full" ? (ru ? "полное питание" : "to‘liq ovqatlanish") : s.mealPlan === "lunch" ? (ru ? "только обед" : "faqat tushlik") : (ru ? "не питается в школе" : "maktabda ovqatlanmaydi");
        const m = db.kitchen.menu[T0];
        const menu = m && s.mealPlan !== "none" ? `\n${ru ? "Меню сегодня" : "Bugungi menyu"}:\n` + [m.breakfast && `🥣 ${m.breakfast}`, m.lunch && `🍲 ${m.lunch}`, m.snack && `🍎 ${m.snack}`].filter(Boolean).join("\n") : "";
        const paid = s.mealPlan === "none" ? "" : s.mealExempt ? (ru ? "\nПитание бесплатное (льгота)." : "\nOvqatlanish bepul (imtiyoz).") : s.mealPaid ? (ru ? "\n✅ Питание оплачено." : "\n✅ Ovqatlanish to‘langan.") : (ru ? "\n❗ Питание не оплачено." : "\n❗ Ovqatlanish to‘lanmagan.");
        const diet = s.diet ? `\n${ru ? "Особое питание" : "Maxsus ovqat"}: ${s.diet}` : "";
        return `${kidLine(s)}\n${ru ? "Питание" : "Ovqatlanish"}: ${plan}${paid}${diet}${menu}`;
      }
      case "att": {
        const month = T0.slice(0, 7);
        const firstIn = new Map<string, string>();
        db.events.filter((e) => e.studentId === s.id && e.type === "in" && e.date.startsWith(month)).forEach((e) => { const p = firstIn.get(e.date); if (!p || e.time < p) firstIn.set(e.date, e.time); });
        const late = [...firstIn.values()].filter((t) => t.slice(0, 5) > LATE_AFTER).length;
        const conduct = ((extra?.conduct as { studentId: string; points: number; kind: string; date: string }[] | undefined) ?? []).filter((c) => c.studentId === s.id).slice(0, 3);
        const cLines = conduct.length ? `\n\n${ru ? "Поведение и достижения" : "Xulq va yutuqlar"}:\n` + conduct.map((c) => `${c.points >= 0 ? "🏅" : "⚠️"} ${fmt(c.date)} — ${c.kind}`).join("\n") : "";
        return `${kidLine(s)}\n${ru ? "В этом месяце пришёл в школу" : "Bu oy maktabga keldi"}: ${firstIn.size} ${ru ? "дн." : "kun"}\n${ru ? "Опозданий" : "Kechikishlar"}: ${late}\n${ru ? "Посещаемость уроков" : "Darslarga qatnashish"}: ${s.lessonPct}%${cLines}`;
      }
      case "school": {
        const cls = db.classes.find((c) => c.id === s.classId);
        const t = cls && db.teachers.find((x) => x.id === cls.teacherId);
        return `${kidLine(s)}\n${ru ? "Классный руководитель" : "Sinf rahbari"}: ${t?.name ?? "—"}${t?.phone ? `\n📞 ${t.phone}` : ""}`;
      }
      default: return "";
    }
  });
  let text = blocks.join("\n\n");
  if (key === "school") {
    const st = db.settings;
    text = `🏫 ${st.school}${st.phone ? `\n📞 ${st.phone}` : ""}${st.address ? `\n📍 ${st.address}` : ""}\n\n${text}`;
  }
  return text;
}

