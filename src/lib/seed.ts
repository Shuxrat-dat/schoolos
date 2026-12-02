import type { DB, Student, Teacher, Guardian, Txn, PassEvent, Notification, ScheduleItem, Gate, Subject, Room, Staff, AppUser, Lesson, Homework, StockItem, Menu, Mailing, Discount } from "./types";
import { TODAY, addDays, hash, fmtDate, monthLabel } from "./utils";

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MALE = ["Азиз", "Жасур", "Бобур", "Шохрух", "Достон", "Умар", "Рустам", "Сардор", "Отабек", "Жахонгир", "Мухаммад", "Али", "Амир", "Темур", "Ислом", "Фарход", "Нодир", "Санжар", "Бекзод", "Дилшод", "Эльдор", "Рахим", "Тимур", "Ибрагим", "Акмал", "Улугбек", "Хусан", "Лазиз", "Мирзо", "Зафар", "Бахтиёр", "Шерзод", "Алишер"];
const FEMALE = ["Мадина", "Зарина", "Нилуфар", "Дилноза", "Шахзода", "Малика", "Сабина", "Гулноза", "Лола", "Феруза", "Ситора", "Азиза", "Камола", "Муниса", "Нигина", "Сурайё", "Ойгул", "Мехрибон", "Рухсора", "Умида", "Хуршида", "Садаф", "Нозима", "Робия", "Зулфия", "Тахмина", "Мафтуна", "Наргиза", "Севинч", "Дилафруз", "Шахноза"];
const SURN = ["Алиев", "Каримов", "Рахимов", "Юсупов", "Абдуллаев", "Исмоилов", "Саидов", "Хасанов", "Турсунов", "Мирзаев", "Ахмедов", "Назаров", "Расулов", "Сулейманов", "Орипов", "Холматов", "Файзуллаев", "Эргашев", "Норматов", "Жураев", "Кодиров", "Умаров", "Бахромов", "Собиров", "Икромов", "Хамидов", "Махмудов", "Шарипов", "Давронов", "Олимов", "Тошматов", "Каюмов", "Негматов", "Бакиров"];
const FATHERS = ["Рустам", "Бахтиёр", "Шухрат", "Анвар", "Фарход", "Нодир", "Алишер", "Улугбек", "Бобур", "Жамшид", "Акмал", "Илхом", "Зафар", "Мансур", "Олим", "Сирожиддин", "Тохир", "Каримжон", "Шавкат", "Дилшод"];
const MOTHERS = ["Гульнора", "Дилфуза", "Шахло", "Малика", "Нодира", "Зебо", "Мохира", "Феруза", "Матлюба", "Гулчехра", "Наргиза", "Ойдин", "Сайёра", "Умида", "Барно", "Хилола"];
const DISTRICTS = ["Мирзо-Улугбекский р-н", "Юнусабадский р-н", "Чиланзарский р-н", "Шайхантахурский р-н", "Яккасарайский р-н", "Мирабадский р-н", "Сергелийский р-н", "Алмазарский р-н"];
const STREETS = ["ул. Амира Темура", "ул. Мустакиллик", "ул. Бунёдкор", "ул. Навои", "ул. Фаробий", "ул. Янгишахар", "ул. Мирзо Улугбека", "ул. Богишамол", "пр. Ахмада Дониша", "ул. Катартал"];
const MEDICAL = ["Аллергия на орехи", "Непереносимость лактозы", "Бронхиальная астма (ингалятор при себе)", "Аллергия на цитрусовые", "Диабет 1 типа — контроль глюкозы", "Аллергия на мёд", "Целиакия (без глютена)", "Аллергия на яйца"];

export const CLASS_IDS = ["1-A", "1-B", "2-A", "2-B", "3-A", "3-B", "4-A", "5-A", "5-B", "6-A", "7-A", "8-A", "9-A", "10-A", "11-A"];
const SIZES = [24, 22, 23, 21, 22, 21, 20, 23, 22, 21, 22, 20, 19, 23, 22];
export const GATES_SEED: Gate[] = [
  { id: "G1", name: "Главный вход A", kind: "in", online: true, firmware: "v3.2.1", lastPing: "10:44", today: 0 },
  { id: "G2", name: "Главный вход B", kind: "in", online: true, firmware: "v3.2.1", lastPing: "10:44", today: 0 },
  { id: "G3", name: "Дополнительный вход", kind: "in", online: false, firmware: "v3.1.8", lastPing: "09:12", today: 0 },
  { id: "G4", name: "Выход", kind: "out", online: true, firmware: "v3.2.1", lastPing: "10:44", today: 0 },
];

const SUBJECTS: Subject[] = ([
  ["math", "Математика", 5, "1–6", "#6366f1"], ["alg", "Алгебра", 3, "7–11", "#8b5cf6"], ["geo", "Геометрия", 2, "7–11", "#a855f7"],
  ["rus", "Русский язык", 4, "1–11", "#0ea5e9"], ["uzb", "Узбекский язык", 3, "1–11", "#10b981"], ["lit", "Литература", 2, "1–11", "#14b8a6"],
  ["eng", "Английский язык", 3, "1–11", "#f59e0b"], ["phy", "Физика", 2, "7–11", "#ef4444"], ["che", "Химия", 2, "7–11", "#f97316"],
  ["bio", "Биология", 2, "5–11", "#22c55e"], ["his", "История", 2, "5–11", "#b45309"], ["geog", "География", 2, "5–11", "#0891b2"],
  ["inf", "Информатика", 2, "5–11", "#3b82f6"], ["pe", "Физкультура", 2, "1–11", "#e11d48"], ["art", "ИЗО", 1, "1–6", "#ec4899"],
  ["mus", "Музыка", 1, "1–6", "#d946ef"], ["tech", "Технология", 1, "1–6", "#78716c"], ["ws", "Окружающий мир", 2, "1–4", "#65a30d"], ["soc", "Обществознание", 1, "9–11", "#475569"],
] as [string, string, number, string, string][]).map(([id, name, hoursWeek, grades, color]) => ({ id, name, hoursWeek, grades, color }));

const PRIM = ["rus", "math", "ws", "lit", "tech"];
const T_DEF: string[][] = [
  ["math"], ["math"], ["alg", "geo"], ["alg", "geo"], ["rus", "lit"], ["rus", "lit"],
  ["uzb"], ["uzb"], ["lit"], ["eng"], ["eng"], ["eng"], ["his", "soc", "geog"],
  ["bio"], ["phy"], ["che"], ["inf"], ["inf"], ["pe"], ["pe"], ["art", "mus", "tech"],
  PRIM, PRIM, PRIM, PRIM, PRIM, PRIM, PRIM,
];
const T_NAMES = ["Каримова Дилфуза", "Рахимов Шавкат", "Исмоилова Нодира", "Юсупов Алишер", "Абдуллаева Гулчехра", "Саидов Фарход", "Хасанова Малика", "Турсунов Бобур", "Мирзаева Зебо", "Ахмедов Жамшид", "Назарова Севара", "Расулов Илхом", "Сулейманов Анвар", "Орипова Матлюба", "Холматов Умар", "Файзуллаева Барно", "Эргашев Тимур", "Норматова Шахло", "Жураев Сардор", "Кодирова Ойдин", "Умарова Гулнора", "Бахромова Хилола", "Собирова Сайёра", "Икромова Мохира", "Хамидова Зулфия", "Махмудов Мансур", "Шарипова Наргиза", "Давронова Нилуфар"];
const ROOM_NAMES = ["101", "102", "103", "104", "105", "106", "107", "201", "202", "203", "204", "205", "206", "207", "208", "Спортзал", "Лаб. физики", "Лаб. химии", "Компьютерный класс 1", "Компьютерный класс 2", "Актовый зал", "Библиотека", "Столовая", "Медкабинет"];
const SPECIAL: Record<string, string> = { pe: "Спортзал", phy: "Лаб. физики", che: "Лаб. химии", inf: "Компьютерный класс 1", mus: "Актовый зал" };
const HOMEROOM_T: Record<string, number> = { "1-A": 21, "1-B": 22, "2-A": 23, "2-B": 24, "3-A": 25, "3-B": 26, "4-A": 27, "5-A": 4, "5-B": 5, "6-A": 0, "7-A": 2, "8-A": 9, "9-A": 12, "10-A": 14, "11-A": 16 };
const CLASS_ROOM: Record<string, string> = Object.fromEntries(CLASS_IDS.map((c, i) => [c, ROOM_NAMES[i]]));

const PLAN: Record<string, Record<string, number>> = {
  primary: { rus: 5, math: 5, uzb: 4, eng: 3, ws: 2, lit: 2, pe: 3, art: 2, mus: 2, tech: 2 },
  mid: { math: 5, rus: 4, uzb: 3, lit: 2, eng: 4, his: 2, geog: 2, bio: 2, inf: 1, pe: 2, art: 1, mus: 1, tech: 1 },
  upper1: { alg: 3, geo: 2, rus: 3, uzb: 3, lit: 2, eng: 3, his: 2, geog: 2, bio: 2, phy: 2, che: 2, inf: 2, pe: 2 },
  upper2: { alg: 3, geo: 2, rus: 2, uzb: 3, lit: 2, eng: 3, his: 2, soc: 1, geog: 1, bio: 2, phy: 3, che: 2, inf: 2, pe: 2 },
};
export const SLOT_TIMES = ["08:30", "09:25", "10:20", "11:25", "12:20", "13:15"];

export function buildSeed(): DB {
  const rnd = mulberry32(2026);
  const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  const shuffle = <T,>(arr: T[]) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const phone = () => `+998 ${pick(["90", "91", "93", "94", "97", "99", "88", "95", "33"])} ${rint(100, 999)} ${rint(10, 99)} ${rint(10, 99)}`;
  const pad = (n: number, l = 2) => String(n).padStart(l, "0");
  const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

  const teachers: Teacher[] = T_NAMES.map((name, i) => ({
    id: `T-${pad(i + 1)}`, name, subjects: T_DEF[i].map((s) => SUBJECTS.find((x) => x.id === s)!.name), phone: phone(),
    email: `t${i + 1}@school.uz`, status: i === 11 ? "vacation" : i === 19 ? "sick" : "active", hired: `${rint(2015, 2025)}-0${rint(1, 9)}-${pad(rint(1, 28))}`,
    education: pick(["ТГПУ им. Низами", "НУУз им. Улугбека", "ТАТУ", "ТГЭУ", "Магистратура, Лондон (British Council)", "ТГПУ, магистр"]), rate: pick([1, 1, 1.25, 1.5]),
  }));
  const classes = CLASS_IDS.map((id) => ({ id, grade: parseInt(id), teacherId: teachers[HOMEROOM_T[id]].id, room: CLASS_ROOM[id], year: "2026/27" }));
  const rooms: Room[] = ROOM_NAMES.map((name, i) => ({
    id: `R-${pad(i + 1)}`, name, floor: i < 7 ? 1 : i < 15 ? 2 : 1,
    capacity: name === "Спортзал" ? 120 : name === "Актовый зал" ? 200 : name === "Столовая" ? 150 : name === "Библиотека" ? 30 : name === "Медкабинет" ? 4 : 26,
    type: i < 15 ? "Учебный класс" : name.startsWith("Лаб") ? "Лаборатория" : name.startsWith("Комп") ? "Компьютерный класс" : "Специальное помещение",
    responsible: i < 15 ? teachers[HOMEROOM_T[CLASS_IDS[i]]].name : pick(teachers).name,
  }));

  // Students
  const used = new Set<string>();
  const students: Student[] = [];
  let n = 0;
  CLASS_IDS.forEach((cid, ci) => {
    const grade = parseInt(cid);
    for (let k = 0; k < SIZES[ci]; k++) {
      n++;
      let first = "", last = "", gender: "M" | "F" = "M", fam = "";
      for (let tries = 0; tries < 60; tries++) {
        gender = rnd() < 0.5 ? "M" : "F";
        fam = pick(SURN);
        first = pick(gender === "M" ? MALE : FEMALE);
        last = gender === "M" ? fam : fam + "а";
        if (!used.has(last + first)) break;
      }
      if (n === 1) { first = "Азиз"; fam = "Алиев"; last = "Алиев"; gender = "M"; }
      if (n === 2) { first = "Мадина"; fam = "Каримов"; last = "Каримова"; gender = "F"; }
      used.add(last + first);
      const dadName = n === 1 ? "Бахтиёр" : pick(FATHERS);
      const patr = dadName + (gender === "M" ? "ович" : "овна");
      const byear = 2019 - (grade - 1) - (rnd() < 0.15 ? 1 : 0);
      const birth = `${byear}-${pad(rint(1, 12))}-${pad(rint(1, 28))}`;
      const mumPrimary = rnd() < 0.55;
      const mum: Guardian = { id: `P-${n}-m`, name: `${fam}а ${pick(MOTHERS)} ${pick(["Рахимовна", "Каримовна", "Алишеровна", "Бахтиёровна", "Шухратовна"])}`, relation: "Мать", phone: phone(), telegram: rnd() < 0.82, primary: mumPrimary };
      const dad: Guardian = { id: `P-${n}-f`, name: `${fam} ${dadName} ${pick(["Рустамович", "Каримович", "Анварович", "Улугбекович"])}`, relation: "Отец", phone: phone(), telegram: rnd() < 0.7, primary: !mumPrimary };
      const guardians = [mum, dad];
      if (rnd() < 0.25) guardians.push({ id: `P-${n}-g`, name: `${pick(SURN)} ${pick(FATHERS)} ${pick(["Рахимович", "Исмоилович"])}`, relation: pick(["Дедушка", "Дядя", "Опекун", "Бабушка"]), phone: phone(), telegram: rnd() < 0.5, primary: false });
      if (n === 1) { mum.name = "Алиева Нигора Рахимовна"; dad.name = "Алиев Бахтиёр Рустамович"; mum.primary = true; dad.primary = false; mum.telegram = true; }
      const r = rnd();
      const agreement: Student["agreement"] = r < 0.6 ? "standard" : r < 0.85 ? "discount" : "custom";
      let tuition = 2000000, discountNote = "—";
      if (agreement === "discount") { const o = pick<[number, string]>([[1500000, "Скидка 25% — второй ребёнок в семье"], [1700000, "Скидка 15% — многодетная семья"], [1800000, "Скидка 10% — отличник учёбы"], [1400000, "Скидка 30% — ребёнок сотрудника"]]); tuition = o[0]; discountNote = o[1]; }
      if (agreement === "custom") { const o = pick<[number, string]>([[1200000, "Индивидуальный договор №" + rint(10, 99)], [1350000, "Индивидуальный договор №" + rint(10, 99)], [2300000, "Расширенный день + английский"], [2500000, "Продлёнка + кружки"]]); tuition = o[0]; discountNote = o[1]; }
      let agr = agreement;
      if (n === 1) { tuition = 2000000; discountNote = "—"; agr = "standard"; }
      const br = rnd();
      const billing: Student["billing"] = n <= 2 ? "monthly" : br < 0.36 ? "monthly" : br < 0.72 ? "quarterly" : "yearly";
      const mp = rnd();
      const medical = rnd() < 0.12 ? pick(MEDICAL) : "";
      students.push({
        id: `S-2026-${pad(n, 4)}`, last, first, patr, fullName: `${last} ${first} ${patr}`, classId: cid, birth, gender,
        address: `${pick(DISTRICTS)}, ${pick(STREETS)}, д. ${rint(1, 120)}, кв. ${rint(1, 90)}`,
        rfid: `RF-${hash("rf" + n).toString(16).toUpperCase().padStart(8, "0").slice(0, 8)}`, blocked: false, status: "active", guardians,
        tuition, agreement: agr, discountNote, discount: tuition < 2000000 ? Math.round((1 - tuition / 2000000) * 100) : 0, billing,
        paid: 0, dueDay: 5, installment: false, payStatus: "pending", lastPay: "", nextPay: "",
        mealPlan: mp < 0.45 ? "full" : mp < 0.86 ? "lunch" : "none", mealPaid: rnd() > 0.04, mealExempt: rnd() < 0.025,
        medical, diet: /лактоз|орех|мёд|цитрус|яйц|глютен/i.test(medical) ? "Индивидуальное меню: " + medical.toLowerCase() : "", lessonPct: Math.min(100, Math.round(100 - Math.pow(rnd(), 2.2) * 24)),
        today: { state: "absent" }, pickupOnly: n === 1 || (grade <= 4 && hash("po" + n) % 10 < 4), enrolled: `${2026 - rint(0, Math.max(0, grade - 1))}-09-01`,
        history: [`2026/27 — ${cid} класс`, ...(grade > 1 ? [`2025/26 — ${grade - 1}-й класс, переведён`] : []), ...(grade > 2 ? [`2024/25 — ${grade - 2}-й класс, переведён`] : [])],
      });
    }
  });
  const byId = (id: string) => students.find((s) => s.id === id)!;

  // Presence: 290 entered, 35 absent
  const order = shuffle(students.filter((s) => s.id !== "S-2026-0001")).map((s) => s.id);
  const absentIds = new Set(order.slice(0, 35));
  order.slice(0, 3).forEach((id) => (byId(id).blocked = true));
  const events: PassEvent[] = [];
  const notifications: Notification[] = [];
  let ev = 0, nt = 0;
  const present = students.filter((s) => !absentIds.has(s.id));
  const exitSet = new Set(shuffle(present.filter((s) => s.id !== "S-2026-0001")).slice(0, 12).map((s) => s.id));
  const gateCounts: Record<string, number> = { G1: 0, G2: 0, G3: 0, G4: 0 };
  present.forEach((s) => {
    const story = s.id === "S-2026-0001";
    const mins = story ? 8 * 60 + 12 : Math.round(7 * 60 + 20 + Math.pow(rnd(), 0.85) * 105);
    const late = mins > 8 * 60 + 35;
    const gate = story ? "G1" : mins < 8 * 60 + 5 && rnd() < 0.12 ? "G3" : rnd() < 0.55 ? "G1" : "G2";
    s.today = { state: "in", inAt: hm(mins), late };
    gateCounts[gate]++;
    const roll = rnd();
    const notify: PassEvent["notify"] = story ? "delivered" : roll < 0.02 ? "failed" : roll < 0.05 ? "sms" : roll < 0.07 ? "pending" : roll < 0.12 ? "sent" : "delivered";
    events.push({ id: `E-${++ev}`, studentId: s.id, type: "in", date: TODAY, time: hm(mins) + ":" + pad(rint(0, 59)), gate, rfid: s.rfid, notify });
    notifications.push({ id: `N-${++nt}`, studentId: s.id, kind: "Вход", channel: notify === "sms" ? "sms" : "telegram", date: TODAY, time: hm(mins), status: notify === "pending" ? "pending" : notify === "sms" ? "delivered" : notify, to: (s.guardians.find((g) => g.primary) ?? s.guardians[0]).phone, text: `Ваш ребёнок ${s.last} ${s.first} прошёл через главный вход школы. Время: ${hm(mins)}, дата: ${fmtDate(TODAY)}` });
    if (exitSet.has(s.id)) {
      const om = rint(9 * 60 + 40, 10 * 60 + 40);
      s.today = { ...s.today, state: "out", outAt: hm(om) };
      gateCounts.G4++;
      events.push({ id: `E-${++ev}`, studentId: s.id, type: "out", date: TODAY, time: hm(om) + ":" + pad(rint(0, 59)), gate: "G4", rfid: s.rfid, notify: rnd() < 0.9 ? "delivered" : "sent" });
      notifications.push({ id: `N-${++nt}`, studentId: s.id, kind: "Выход", channel: "telegram", date: TODAY, time: hm(om), status: "delivered", to: s.guardians[0]?.phone ?? "", text: `Ваш ребёнок ${s.last} ${s.first} покинул территорию школы. Время: ${hm(om)}` });
    }
  });
  absentIds.forEach((id) => {
    const s = byId(id);
    s.today = { state: "absent", excused: rnd() < 0.3 };
    notifications.push({ id: `N-${++nt}`, studentId: id, kind: "Отсутствие", channel: "telegram", date: TODAY, time: "09:15", status: rnd() < 0.9 ? "delivered" : "failed", to: s.guardians[0]?.phone ?? "", text: `Ваш ребёнок ${s.last} ${s.first} отсутствует на занятиях сегодня.` });
  });
  events.sort((a, b) => (a.time < b.time ? 1 : -1));
  const gates = GATES_SEED.map((g) => ({ ...g, today: gateCounts[g.id] }));

  // Meals: exactly 270 eligible among present
  const eligible = (s: Student) => s.mealPlan !== "none" && !s.mealExempt && s.mealPaid;
  const pres = () => students.filter((s) => s.today.state !== "absent");
  const az = byId("S-2026-0001");
  az.mealPlan = "full"; az.mealPaid = true; az.mealExempt = false;
  let cur = pres().filter(eligible).length;
  for (const s of shuffle(pres().filter((x) => x.id !== az.id))) {
    if (cur === 270) break;
    if (cur > 270 && eligible(s)) { if (rnd() < 0.5) s.mealPlan = "none"; else s.mealPaid = false; cur--; }
    else if (cur < 270 && !eligible(s)) { s.mealPlan = "lunch"; s.mealPaid = true; s.mealExempt = false; cur++; }
  }

  // Finance
  const txns: Txn[] = [];
  const monthly = students.filter((s) => s.billing === "monthly");
  const methods = ["Наличные", "Карта Humo", "Карта Uzcard", "Click", "Payme", "Банковский перевод"];
  const cashiers = ["Юсупова Н. (бухгалтер)", "Касса №1"];
  let rc = 1200;
  const addTxn = (s: Student, amount: number, day: number) => {
    const m = pick(methods);
    txns.push({ id: `TX-${rc}`, studentId: s.id, amount, date: `2026-11-${pad(day)}`, time: `${pad(rint(8, 18))}:${pad(rint(0, 59))}`, method: m, kind: "tuition", note: `Оплата обучения, ${monthLabel()}`, receipt: `RC-26-${pad(rc++, 6)}`, by: m === "Click" || m === "Payme" ? "Онлайн-эквайринг" : pick(cashiers) });
  };
  const D_N = 12;
  const mShuf = shuffle(monthly.filter((s) => s.id !== az.id));
  const D = mShuf.slice(0, D_N);
  const bal = D.map((s) => Math.min(s.tuition, rint(8, 20) * 100000));
  let delta = 18500000 - bal.reduce((a, b) => a + b, 0), guard = 0;
  while (delta !== 0 && guard++ < 20000) {
    const step = delta > 0 ? 100000 : -100000;
    const i = guard % D_N;
    if (bal[i] + step >= 100000 && bal[i] + step <= D[i].tuition) { bal[i] += step; delta -= step; }
  }
  let dPaid = 0;
  D.forEach((s, i) => {
    s.paid = s.tuition - bal[i]; dPaid += s.paid; s.payStatus = "overdue"; s.dueDay = rint(3, 12); s.installment = rnd() < 0.4;
    if (s.paid > 0) { addTxn(s, s.paid, rint(1, 8)); s.lastPay = txns[txns.length - 1].date; } else s.lastPay = "2026-10-" + pad(rint(5, 20));
    s.nextPay = `2026-11-${pad(s.dueDay)}`;
  });
  let remaining = 145000000 - dPaid;
  const rest = [az, ...mShuf.slice(D_N)];
  rest.forEach((s) => {
    if (remaining >= s.tuition) {
      remaining -= s.tuition; s.paid = s.tuition; s.payStatus = "paid"; s.dueDay = rint(1, 16);
      if (rnd() < 0.15 && s.id !== az.id) { const half = s.tuition / 2; addTxn(s, half, Math.max(1, s.dueDay - 3)); addTxn(s, half, s.dueDay); s.installment = true; }
      else addTxn(s, s.tuition, s.id === az.id ? 3 : s.dueDay);
      s.lastPay = txns[txns.length - 1].date; s.nextPay = "2026-12-" + pad(s.dueDay);
    } else if (remaining > 0) {
      s.paid = remaining; s.payStatus = "partial"; s.installment = true; s.dueDay = rint(10, 16); addTxn(s, remaining, rint(5, 16)); s.lastPay = txns[txns.length - 1].date; s.nextPay = `2026-11-${pad(Math.min(28, s.dueDay + 10))}`; remaining = 0;
    } else { s.paid = 0; s.payStatus = "pending"; s.dueDay = rint(17, 28); s.nextPay = `2026-11-${pad(s.dueDay)}`; s.lastPay = "2026-10-" + pad(rint(15, 28)); }
  });
  students.filter((s) => s.billing !== "monthly").forEach((s) => {
    const months = s.billing === "quarterly" ? 3 : 10;
    s.paid = s.tuition * months; s.payStatus = "paid"; s.dueDay = 1;
    s.lastPay = s.billing === "quarterly" ? `2026-09-${pad(rint(1, 10))}` : `2026-08-${pad(rint(15, 31))}`;
    s.nextPay = s.billing === "quarterly" ? "2026-12-01" : "2027-09-01";
    if (s.billing === "quarterly") s.installment = rnd() < 0.2;
  });
  txns.sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  txns.slice(0, 6).forEach((t) => { const s = byId(t.studentId); notifications.push({ id: `N-${++nt}`, studentId: s.id, kind: "Оплата получена", channel: "telegram", date: t.date, time: t.time, status: "delivered", to: s.guardians[0]?.phone ?? "", text: `Оплата ${t.amount.toLocaleString("ru-RU")} UZS получена. Квитанция ${t.receipt}. Спасибо!` }); });
  D.slice(0, 5).forEach((s) => notifications.push({ id: `N-${++nt}`, studentId: s.id, kind: "Приближается оплата", channel: "sms", date: TODAY, time: "09:00", status: "delivered", to: s.guardians[0]?.phone ?? "", text: "Напоминание: есть задолженность по оплате обучения. Просим оплатить до 20-го числа." }));
  notifications.sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));

  // Schedule (greedy, avoiding teacher clashes)
  const schedule: ScheduleItem[] = [];
  const tBySub = (sid: string) => teachers.filter((t) => t.subjects.includes(SUBJECTS.find((x) => x.id === sid)!.name));
  const busy = new Set<string>();
  const remain: Record<string, Record<string, number>> = {};
  CLASS_IDS.forEach((cid) => { const g = parseInt(cid); remain[cid] = { ...(g <= 4 ? PLAN.primary : g <= 6 ? PLAN.mid : g <= 8 ? PLAN.upper1 : PLAN.upper2) }; });
  const teacherFor = (cid: string, sid: string, day: number, slot: number) => {
    const g = parseInt(cid);
    let pool = tBySub(sid);
    if (g <= 4 && PRIM.includes(sid)) pool = [teachers[HOMEROOM_T[cid]]];
    else pool = pool.filter((t) => teachers.indexOf(t) < 21);
    if (!pool.length) pool = tBySub(sid);
    const start = CLASS_IDS.indexOf(cid) % Math.max(1, pool.length);
    for (let k = 0; k < pool.length; k++) { const t = pool[(start + k) % pool.length]; if (!busy.has(`${t.id}|${day}|${slot}`)) return t; }
    return null;
  };
  for (let day = 1; day <= 5; day++) {
    for (let slot = 0; slot < 6; slot++) {
      CLASS_IDS.forEach((cid) => {
        const prev = schedule.find((x) => x.classId === cid && x.day === day && x.slot === slot - 1)?.subjectId;
        const usedToday = schedule.filter((x) => x.classId === cid && x.day === day).map((x) => x.subjectId);
        const cands = Object.entries(remain[cid]).filter(([, v]) => v > 0)
          .map(([k, v]) => ({ k, score: v + (usedToday.includes(k) ? -3 : 0) + (k === prev ? -6 : 0) + rnd() * 1.8 }))
          .sort((a, b) => b.score - a.score);
        let chosen: [string, string] | null = null;
        for (const c of cands) { const t = teacherFor(cid, c.k, day, slot); if (t) { chosen = [c.k, t.id]; break; } }
        if (!chosen) { const sid = cands[0]?.k ?? "rus"; const t = tBySub(sid)[0] ?? teachers[0]; chosen = [sid, t.id]; }
        remain[cid][chosen[0]] = (remain[cid][chosen[0]] ?? 1) - 1;
        busy.add(`${chosen[1]}|${day}|${slot}`);
        schedule.push({ id: `SC-${cid}-${day}-${slot}`, classId: cid, day, slot, subjectId: chosen[0], teacherId: chosen[1], room: SPECIAL[chosen[0]] ?? CLASS_ROOM[cid] });
      });
    }
  }

  const staff: Staff[] = ([
    ["Хакимов Отабек Шухратович", "Директор", "Администрация", 18000000], ["Рахимова Дильбар Анваровна", "Заместитель директора по учебной работе", "Администрация", 12000000],
    ["Юсупова Нигина Бобуровна", "Бухгалтер", "Администрация", 9000000], ["Исмоилова Сабина Алишеровна", "Секретарь-делопроизводитель", "Администрация", 6000000],
    ["Салимов Жахонгир Ильхомович", "Завхоз", "Администрация", 6500000], ["Каримов Азамат Рустамович", "Системный администратор", "Администрация", 8000000],
    ["Эргашева Лола Фарруховна", "Менеджер по приёму", "Администрация", 7000000], ["Нуриддинов Сардор Баходирович", "Заместитель директора по воспитанию", "Администрация", 11000000],
    ["Турдиев Мирзо Каримович", "Начальник охраны", "Охрана", 5500000], ["Абдурахманов Улугбек Тохирович", "Охранник", "Охрана", 4500000], ["Собиров Икром Мансурович", "Охранник", "Охрана", 4500000], ["Жалилов Рашид Нодирович", "Охранник", "Охрана", 4500000],
    ["Умарова Гулнора Саидовна", "Шеф-повар", "Кухня", 7000000], ["Хасанова Зебо Олимовна", "Повар", "Кухня", 5000000], ["Назарова Матлюба Каримовна", "Повар", "Кухня", 5000000], ["Орипова Шахло Рустамовна", "Помощник повара", "Кухня", 3800000], ["Махмудова Дилором Анваровна", "Кладовщик", "Кухня", 4200000],
    ["Бекмуродова Рано Шавкатовна", "Медсестра", "Медпункт", 5200000], ["Давронов Сирожиддин Ильясович", "Уборщик", "Техперсонал", 3500000], ["Олимова Хилола Фарходовна", "Библиотекарь", "Техперсонал", 4000000],
  ] as [string, string, string, number][]).map(([name, position, dept, salary], i) => ({ id: `ST-${pad(i + 1)}`, name, position, dept, phone: phone(), status: i === 6 ? "vacation" : "active", hired: `${rint(2016, 2025)}-0${rint(1, 9)}-${pad(rint(1, 28))}`, salary }) as Staff);
  const users: AppUser[] = [
    { id: "U-1", name: "Шухрат Эргашев", email: "super@schoolos.uz", role: "superadmin", status: "active", lastLogin: "2026-11-16 08:01" },
    { id: "U-2", name: "Хакимов Отабек", email: "director@school.uz", role: "director", status: "active", lastLogin: "2026-11-16 07:48" },
    { id: "U-3", name: "Исмоилова Сабина", email: "admin@school.uz", role: "admin", status: "active", lastLogin: "2026-11-16 08:10" },
    { id: "U-4", name: "Юсупова Нигина", email: "finance@school.uz", role: "accountant", status: "active", lastLogin: "2026-11-15 17:22" },
    { id: "U-5", name: teachers[0].name, email: "t1@school.uz", role: "teacher", teacherId: teachers[0].id, status: "active", lastLogin: "2026-11-16 08:05" },
    { id: "U-6", name: teachers[9].name, email: "t10@school.uz", role: "teacher", teacherId: teachers[9].id, status: "active", lastLogin: "2026-11-16 08:20" },
    { id: "U-7", name: "Турдиев Мирзо", email: "security@school.uz", role: "security", status: "active", lastLogin: "2026-11-16 06:55" },
    { id: "U-8", name: "Умарова Гулнора", email: "kitchen@school.uz", role: "kitchen", status: "active", lastLogin: "2026-11-16 06:40" },
    { id: "U-9", name: "Алиева Нигора", email: "parent1@mail.uz", role: "parent", studentIds: ["S-2026-0001"], status: "active", lastLogin: "2026-11-16 08:13" },
    { id: "U-10", name: "Каримов Шухрат", email: "parent2@mail.uz", role: "parent", studentIds: ["S-2026-0002"], status: "blocked", lastLogin: "2026-10-02 19:40" },
  ];
  const cnt = (re: RegExp) => students.filter((s) => re.test(s.discountNote)).length;
  const discounts: Discount[] = [
    { id: "D-1", name: "Второй ребёнок в семье", type: "percent", value: 25, reason: "Семья с двумя и более детьми", students: cnt(/25%/), active: true },
    { id: "D-2", name: "Многодетная семья", type: "percent", value: 15, reason: "Три и более ребёнка", students: cnt(/15%/), active: true },
    { id: "D-3", name: "Отличник учёбы", type: "percent", value: 10, reason: "Средний балл ≥ 4.8", students: cnt(/10%/), active: true },
    { id: "D-4", name: "Ребёнок сотрудника", type: "percent", value: 30, reason: "Сотрудники школы", students: cnt(/30%/), active: true },
    { id: "D-5", name: "Индивидуальный договор", type: "custom", value: 0, reason: "По решению директора", students: students.filter((s) => s.agreement === "custom").length, active: true },
    { id: "D-6", name: "Скидка за годовую оплату", type: "percent", value: 8, reason: "Оплата за 10 месяцев вперёд", students: students.filter((s) => s.billing === "yearly").length, active: true },
    { id: "D-7", name: "Грант «Талант-2026»", type: "fixed", value: 500000, reason: "Победители олимпиад", students: 6, active: false },
  ];

  const lessons: Lesson[] = [];
  const topics: Record<string, string[]> = { math: ["Дроби и действия с ними", "Десятичные дроби", "Проценты", "Уравнения"], alg: ["Квадратные уравнения", "Функции и графики", "Неравенства", "Прогрессии"], rus: ["Причастный оборот", "Склонение существительных", "Сложное предложение"], eng: ["Present Perfect", "Travelling and tourism", "Conditionals"], phy: ["Закон Ома", "Движение по окружности", "Работа и мощность"], bio: ["Клеточное строение", "Генетика", "Фотосинтез"], his: ["Эпоха Амира Темура", "Бухарский эмират", "Независимость Узбекистана"], inf: ["Алгоритмы", "Основы Python", "Электронные таблицы"], che: ["Периодическая система", "Кислоты и основания"], geog: ["Климатические пояса", "Население Узбекистана"], lit: ["Алишер Навои. Жизнь и творчество", "Басни Крылова"], uzb: ["Fe’l zamonlari", "So‘z turkumlari"] };
  schedule.filter((x) => x.day === 1).filter((_, i) => i % 3 === 0).slice(0, 30).forEach((x, i) => {
    const tt = topics[x.subjectId] ?? ["Повторение материала", "Контрольная работа", "Практическая работа"];
    lessons.push({ id: `L-${i + 1}`, date: i < 16 ? TODAY : addDays(TODAY, -(1 + (i % 7))), classId: x.classId, subjectId: x.subjectId, teacherId: x.teacherId, topic: tt[i % tt.length], status: i % 11 === 5 ? "replaced" : x.slot >= 3 && i < 16 ? "planned" : "conducted", slot: x.slot });
  });
  const homework: Homework[] = [];
  for (let i = 0; i < 28; i++) {
    const x = schedule[(i * 37) % schedule.length];
    const tt = topics[x.subjectId] ?? ["Повторить параграф", "Выполнить упражнения"];
    homework.push({ id: `HW-${i + 1}`, classId: x.classId, subjectId: x.subjectId, teacherId: x.teacherId, title: `${tt[i % tt.length]} — упр. ${rint(3, 40)}–${rint(41, 60)}`, due: addDays(TODAY, rint(-3, 6)), status: i % 6 === 0 ? "checked" : "active", submitted: rint(8, 22) });
  }
  homework.forEach((h) => { if (h.status === "active" && h.due < TODAY) h.status = "overdue"; });

  const mk = (b: string, l: string, s: string, sp: string): Menu => ({ breakfast: b, lunch: l, snack: s, special: sp });
  const menus: Menu[] = [
    mk("Молочная рисовая каша, бутерброд с маслом, чай", "Шурпа, плов с говядиной, салат из свежих овощей, компот", "Кефир, булочка с изюмом", "Безлактозная каша на рисовом молоке; безглютеновый хлеб"),
    mk("Омлет, лепёшка, какао", "Мастава, котлета с гречкой, огурцы-помидоры, морс", "Яблоко, печенье", "Овощное рагу вместо котлеты (аллергия на яйца)"),
    mk("Манная каша, сыр, чай", "Лагман, компот из сухофруктов", "Йогурт, банан", "Куриное филе на пару (диета)"),
    mk("Сырники со сметаной, чай", "Овощной суп, картофельное пюре, рыба запечённая, салат", "Молоко, самса с тыквой", "Без цитрусовых: компот яблочный"),
    mk("Овсяная каша с фруктами, какао", "Борщ, макароны с куриным гуляшом, компот", "Кефир, лепёшка", "Овощи на пару вместо гуляша"),
  ];
  const menu: Record<string, Menu> = {};
  for (let i = 0; i < 7; i++) menu[addDays(TODAY, i - 1)] = menus[(i + 4) % 5];
  const stock: StockItem[] = ([
    ["Рис «Девзира»", "кг", 180, 60, "Крупы"], ["Говядина", "кг", 64, 40, "Мясо"], ["Курица (филе)", "кг", 48, 30, "Мясо"], ["Картофель", "кг", 220, 100, "Овощи"], ["Морковь", "кг", 95, 50, "Овощи"], ["Лук репчатый", "кг", 70, 40, "Овощи"],
    ["Мука пшеничная", "кг", 150, 80, "Бакалея"], ["Масло подсолнечное", "л", 38, 25, "Бакалея"], ["Молоко 2.5%", "л", 90, 80, "Молочные"], ["Кефир", "л", 42, 60, "Молочные"], ["Яйца", "шт", 320, 300, "Бакалея"], ["Гречка", "кг", 55, 30, "Крупы"], ["Макароны", "кг", 72, 30, "Бакалея"], ["Яблоки", "кг", 85, 50, "Фрукты"],
  ] as [string, string, number, number, string][]).map(([name, unit, qty, min, cat], i) => ({ id: `SK-${i + 1}`, name, unit, qty, min, cat }));
  const usage = ([["Рис «Девзира»", 24, "кг", "Плов, 15.11"], ["Говядина", 18, "кг", "Плов, 15.11"], ["Морковь", 22, "кг", "Плов, 15.11"], ["Картофель", 40, "кг", "Пюре и суп"], ["Молоко 2.5%", 30, "л", "Каши"], ["Яйца", 120, "шт", "Омлет"], ["Масло подсолнечное", 6, "л", "Плов"]] as [string, number, string, string][])
    .map(([item, qty, unit, note], i) => ({ id: `US-${i}`, date: addDays(TODAY, -(1 + (i % 3))), item, qty, unit, note }));
  const history = Array.from({ length: 10 }, (_, i) => { const exp = rint(250, 281); return { date: addDays(TODAY, -(10 - i)), expected: exp + rint(5, 15), portions: exp, served: exp - rint(0, 6), extra: rint(6, 14) }; });

  const mailings: Mailing[] = [
    { id: "M-1", title: "Родительское собрание 20 ноября", text: "Уважаемые родители! 20 ноября в 18:00 состоится общешкольное собрание.", audience: "Все родители", channel: "Telegram + SMS", date: "2026-11-12", recipients: 598, delivered: 591, status: "sent" },
    { id: "M-2", title: "Изменение расписания 5-A", text: "В четверг первый урок заменён.", audience: "Класс 5-A", channel: "Telegram", date: "2026-11-10", recipients: 41, delivered: 41, status: "sent" },
    { id: "M-3", title: "Напоминание об оплате", text: "Просим оплатить обучение до 20 ноября.", audience: "Должники", channel: "SMS", date: "2026-11-09", recipients: 24, delivered: 23, status: "sent" },
    { id: "M-4", title: "Осенние каникулы", text: "Осенние каникулы с 1 по 9 ноября.", audience: "Все родители", channel: "Telegram", date: "2026-10-28", recipients: 598, delivered: 590, status: "sent" },
  ];

  return {
    day: TODAY,
    students, teachers, classes, subjects: SUBJECTS, rooms, staff, users, discounts, txns, events, notifications, gates, schedule, lessons, homework, mailings,
    kitchen: { prepared: {}, served: {}, extra: 12, planGeneratedAt: null, menu, stock, usage, history },
    att: {}, attLog: [
      { id: "AL-1", date: addDays(TODAY, -1), time: "09:40", user: teachers[0].name, classId: "6-A", subjectId: "math", text: "Отмечены все присутствующими, 2 опоздали" },
      { id: "AL-2", date: addDays(TODAY, -1), time: "11:35", user: teachers[9].name, classId: "8-A", subjectId: "eng", text: "Статус изменён: отсутствует → уважительная причина" },
    ],
    grades: {},
    settings: { school: "Частная школа «Эврика»", tgBot: "@SchoolOS_Eureka_bot", tgToken: "", tgOn: true, smsProvider: "Eskiz.uz", smsBalance: 1240000, smsOn: true, notifyTypes: { "Вход / выход": true, Отсутствие: true, Опоздание: true, "Напоминание об оплате": true, "Оплата получена": true, "Домашнее задание": true, "Изменение расписания": true, "Сообщения администрации": true }, recipients: "Основной родитель + дополнительные контакты", fallbackSms: true, stdTuition: 2000000 },
  };
}

/**
 * Чистая база для реальной школы: без учеников, сотрудников, платежей и журналов.
 * Остаются стандартный список предметов и настройки по умолчанию; всё остальное школа вносит сама или импортирует.
 */
export function buildEmpty(school: string): DB {
  const s = buildSeed();
  return {
    day: TODAY,
    students: [], teachers: [], classes: [], subjects: s.subjects, rooms: [], staff: [], users: [], discounts: [],
    txns: [], events: [], notifications: [], gates: [], schedule: [], lessons: [], homework: [], mailings: [],
    kitchen: { prepared: {}, served: {}, extra: 0, planGeneratedAt: null, menu: {}, stock: [], usage: [], history: [] },
    att: {}, attLog: [], grades: {},
    settings: { ...s.settings, school, tgBot: "", tgToken: "", smsBalance: 0, smsKey: "", paymentsOn: false },
  };
}
