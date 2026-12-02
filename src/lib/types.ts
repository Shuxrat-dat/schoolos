export type Role = "superadmin" | "director" | "deputy" | "admin" | "accountant" | "teacher" | "security" | "kitchen" | "parent" | "student";
export type Lang = "ru" | "uz";

export interface Guardian { id: string; name: string; relation: string; phone: string; telegram: boolean; primary: boolean }
export type PayStatus = "paid" | "partial" | "overdue" | "pending";
export interface Student {
  id: string; last: string; first: string; patr: string; fullName: string; classId: string; birth: string; gender: "M" | "F";
  address: string; rfid: string; blocked: boolean; status: "active" | "suspended" | "transferred";
  guardians: Guardian[];
  tuition: number; agreement: "standard" | "discount" | "custom"; discountNote: string; discount: number; billing: "monthly" | "quarterly" | "yearly";
  paid: number; dueDay: number; installment: boolean; payStatus: PayStatus; lastPay: string; nextPay: string;
  mealPlan: "full" | "lunch" | "none"; mealPaid: boolean; mealExempt: boolean; medical: string; diet: string;
  lessonPct: number; today: { state: "absent" | "in" | "out"; inAt?: string; outAt?: string; late?: boolean; excused?: boolean };
  /** Отдавать только доверенному лицу: выход через турникет блокируется, выдача только через пост охраны */
  pickupOnly?: boolean;
  /** Номер сотрудника (Employee No.) этого ученика в терминалах Hikvision. Пусто — сопоставление по ID ученика или номеру карты. */
  hikId?: string;
  enrolled: string; history: string[];
}
export interface Teacher { id: string; name: string; subjects: string[]; phone: string; email: string; status: "active" | "vacation" | "sick"; hired: string; education: string; rate: number }
export interface SchoolClass { id: string; grade: number; teacherId: string; room: string; year: string }
export interface Subject { id: string; name: string; hoursWeek: number; grades: string; color: string }
export interface Room { id: string; name: string; floor: number; capacity: number; type: string; responsible: string }
export interface Staff { id: string; name: string; position: string; dept: string; phone: string; status: "active" | "vacation"; hired: string; salary: number }
export interface AppUser { id: string; name: string; email: string; role: Role; status: "active" | "blocked"; lastLogin: string; /** PBKDF2-SHA256 хэш пароля (hex) и соль */ passwordHash?: string; salt?: string; /** Привязка учителя к карточке преподавателя */ teacherId?: string; /** Дети родителя */ studentIds?: string[]; mustChangePassword?: boolean; /** Пароль задан (сервер отдаёт браузеру только этот признак, без хэша) */ hasPassword?: boolean }
export interface Discount { id: string; name: string; type: "percent" | "fixed" | "custom"; value: number; reason: string; students: number; active: boolean }
export interface Txn { id: string; studentId: string; amount: number; date: string; time: string; method: string; kind: "tuition" | "meal" | "refund" | "other"; note: string; receipt: string; by: string }
export interface PassEvent { id: string; studentId: string; type: "in" | "out"; date: string; time: string; gate: string; rfid: string; notify: "delivered" | "sent" | "failed" | "pending" | "sms" }
export interface Notification { id: string; studentId: string; kind: string; channel: "telegram" | "sms"; text: string; date: string; time: string; status: "delivered" | "sent" | "failed" | "pending"; to: string }
export interface Gate {
  id: string; name: string; kind: "in" | "out"; online: boolean; firmware: string; lastPing: string; today: number;
  /** IP-адрес терминала Hikvision в локальной сети школы. По нему события терминала привязываются к турникету. */
  ip?: string; model?: string; serial?: string;
}
export interface ScheduleItem { id: string; classId: string; day: number; slot: number; subjectId: string; teacherId: string; room: string; substituted?: boolean }
export interface Lesson { id: string; date: string; classId: string; subjectId: string; teacherId: string; topic: string; status: "conducted" | "planned" | "replaced"; slot: number }
export interface Homework { id: string; classId: string; subjectId: string; teacherId: string; title: string; due: string; status: "active" | "checked" | "overdue"; submitted: number }
export interface Mailing { id: string; title: string; text: string; audience: string; channel: string; date: string; recipients: number; delivered: number; status: "sent" | "scheduled" }
export interface StockItem { id: string; name: string; unit: string; qty: number; min: number; cat: string }
export interface Menu { breakfast: string; lunch: string; snack: string; special: string }
export interface AttLog { id: string; date: string; time: string; user: string; classId: string; subjectId: string; text: string }
export type AttStatus = "present" | "absent" | "late" | "excused";

export interface Kitchen {
  prepared: Record<string, number>; served: Record<string, number>; extra: number; planGeneratedAt: string | null; /** Дата (YYYY-MM-DD), когда план утверждён и продукты списаны — защита от повторного списания */ planApprovedOn?: string;
  menu: Record<string, Menu>; stock: StockItem[]; usage: { id: string; date: string; item: string; qty: number; unit: string; note: string }[];
  history: { date: string; expected: number; portions: number; served: number; extra: number }[];
}

export interface DB {
  /** Учётный день (YYYY-MM-DD). При смене дня сбрасываются дневные показатели. */
  day?: string;
  /** Номер последнего события терминалов, уже перенесённого в журнал проходов (курсор очереди сервера). */
  hikCursor?: number;
  /** Идентификатор очереди событий на сервере, к которой относится курсор. */
  hikQueue?: string;
  students: Student[]; teachers: Teacher[]; classes: SchoolClass[]; subjects: Subject[]; rooms: Room[]; staff: Staff[]; users: AppUser[];
  discounts: Discount[]; txns: Txn[]; events: PassEvent[]; notifications: Notification[]; gates: Gate[]; schedule: ScheduleItem[];
  lessons: Lesson[]; homework: Homework[]; mailings: Mailing[]; kitchen: Kitchen;
  att: Record<string, Record<string, AttStatus>>; attLog: AttLog[]; grades: Record<string, number>;
  settings: { clickService?: string; clickMerchant?: string; address?: string; /** Телефон школы — показывается родителям в Telegram-боте */ phone?: string; /** Картинка QR-кода бота для памятки родителям (data URL) */ tgQr?: string; /** Ключ Google Gemini для ИИ-помощника (видят только руководители) */ geminiKey?: string; geminiModel?: string; startTime?: string; year?: string; paymentsOn?: boolean; paymentMerchant?: string; smsKey?: string; smsSender?: string; school: string; tgBot: string; tgToken: string; tgOn: boolean; smsProvider: string; smsBalance: number; smsOn: boolean; notifyTypes: Record<string, boolean>; recipients: string; fallbackSms: boolean; stdTuition: number };
}
