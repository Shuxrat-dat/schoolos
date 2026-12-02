/**
 * Синхронизация данных между устройствами и сервером.
 *
 * Браузер отправляет не всю базу, а только изменения (операции) по сравнению с последней версией, полученной с сервера.
 * Списки записей с полем id сравниваются по записям, вложенные объекты — по ключам. Поэтому правки разных людей
 * в разных записях не затирают друг друга; одновременная правка одной и той же записи — побеждает последняя.
 *
 * Модуль чистый: работает и в браузере, и на сервере.
 */

export type Op =
  | { k: string; t: "arr"; up: { id: string }[]; del: string[] }
  | { k: string; t: "obj"; set: Record<string, unknown>; del: string[] }
  | { k: string; t: "val"; v: unknown };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isIdList = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === "string");

/** Изменения от prev к next на верхнем уровне объекта. Сравнение по ссылкам: неизменённые записи не отправляются. */
export function diff(prev: Obj | null | undefined, next: Obj): Op[] {
  const ops: Op[] = [];
  const p = prev ?? {};
  for (const k of new Set([...Object.keys(p), ...Object.keys(next)])) {
    const a = p[k], b = next[k];
    if (a === b) continue;
    if (isIdList(a) && isIdList(b)) {
      const before = new Map(a.map((x) => [x.id, x]));
      const after = new Set(b.map((x) => x.id));
      const up = b.filter((x) => before.get(x.id) !== x);
      const del = a.filter((x) => !after.has(x.id)).map((x) => x.id);
      if (up.length || del.length) ops.push({ k, t: "arr", up, del });
    } else if (isObj(a) && isObj(b)) {
      const set: Obj = {}; const del: string[] = [];
      for (const kk of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(kk in b)) del.push(kk);
        else if (a[kk] !== b[kk]) set[kk] = b[kk];
      }
      if (Object.keys(set).length || del.length) ops.push({ k, t: "obj", set, del });
    } else ops.push({ k, t: "val", v: b === undefined ? null : b });
  }
  return ops;
}

/** Применяет операции к объекту, не изменяя исходный. Новые записи добавляются в начало списка (как в приложении). */
export function applyOps<T extends Obj>(base: T, ops: Op[]): T {
  const out: Obj = { ...base };
  for (const op of ops) {
    if (op.t === "val") { out[op.k] = op.v; continue; }
    if (op.t === "obj") {
      const cur = isObj(out[op.k]) ? { ...(out[op.k] as Obj) } : {};
      for (const kk of op.del) delete cur[kk];
      Object.assign(cur, op.set);
      out[op.k] = cur;
      continue;
    }
    const list = Array.isArray(out[op.k]) ? [...(out[op.k] as { id: string }[])] : [];
    const del = new Set(op.del);
    const idx = new Map(list.map((x, i) => [x.id, i]));
    const fresh: { id: string }[] = [];
    for (const u of op.up) {
      const i = idx.get(u.id);
      if (i !== undefined) list[i] = u; else fresh.push(u);
    }
    out[op.k] = [...fresh, ...list].filter((x) => !del.has(x.id));
  }
  return out as T;
}
