"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm, type FieldValues, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Button, ConfirmDialog, Dropdown, Field, Input, Modal, PageHeader, Select, Textarea, type MenuItem } from "./ui";
import { DataTable } from "./DataTable";
import { useApp, type Coll } from "@/lib/store";

export interface FieldDef {
  name: string; label: string; type?: "text" | "number" | "select" | "date" | "textarea" | "tel" | "email" | "checkbox";
  options?: { value: string; label: string }[]; required?: boolean; min?: number; max?: number; placeholder?: string; full?: boolean; hint?: string;
}

function buildSchema(fields: FieldDef[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    if (f.type === "number") {
      let n = z.coerce.number({ error: "Введите число" });
      if (f.min != null) n = n.min(f.min, `Не меньше ${f.min}`);
      if (f.max != null) n = n.max(f.max, `Не больше ${f.max}`);
      shape[f.name] = n;
    } else if (f.type === "checkbox") shape[f.name] = z.boolean();
    else if (f.type === "email") shape[f.name] = f.required ? z.string().email("Некорректный e-mail") : z.string().email("Некорректный e-mail").or(z.literal(""));
    else if (f.type === "tel") shape[f.name] = f.required ? z.string().regex(/^\+?[\d\s()-]{9,}$/, "Формат: +998 90 123 45 67") : z.string();
    else shape[f.name] = f.required ? z.string().min(1, "Обязательное поле") : z.string();
  }
  return z.object(shape);
}

export function FormModal<T extends FieldValues>({ open, onClose, title, sub, fields, initial, onSubmit, submitLabel = "Сохранить", extra }: {
  open: boolean; onClose: () => void; title: string; sub?: string; fields: FieldDef[]; initial: Partial<T>; onSubmit: (v: T) => void; submitLabel?: string; extra?: ReactNode;
}) {
  const schema = useMemo(() => buildSchema(fields), [fields]);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<T>({ resolver: zodResolver(schema) as unknown as Resolver<T>, defaultValues: initial as never });
  useEffect(() => { if (open) reset(initial as never); }, [open, initial, reset]);
  const err = (n: string) => (errors as Record<string, { message?: string }>)[n]?.message;
  return (
    <Modal open={open} onClose={onClose} title={title} sub={sub} size={fields.length > 8 ? "lg" : "md"}
      footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" disabled={isSubmitting} onClick={handleSubmit((v) => { onSubmit(v as T); })}>{submitLabel}</Button></>}>
      <form onSubmit={handleSubmit((v) => onSubmit(v as T))} className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => {
          const common = { ...register(f.name as never) };
          return (
            <Field key={f.name} label={f.label + (f.required ? " *" : "")} error={err(f.name)} hint={f.hint} className={f.full || f.type === "textarea" ? "sm:col-span-2" : ""}>
              {f.type === "select" ? (
                <Select {...common}>{!f.required && <option value="">—</option>}{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              ) : f.type === "textarea" ? <Textarea rows={3} placeholder={f.placeholder} {...common} />
                : f.type === "checkbox" ? <input type="checkbox" className="h-5 w-5 accent-[var(--brand)] sm:h-4 sm:w-4" {...common} />
                : <Input type={f.type === "number" ? "number" : f.type ?? "text"} placeholder={f.placeholder} step={f.type === "number" ? "any" : undefined} {...common} />}
            </Field>
          );
        })}
        {extra}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

export function CrudPage<T extends { id: string }>({ coll, title, sub, items, columns, fields, makeNew, searchText, filters, addLabel = "Добавить", exportName, exportRow, rowActions, onRowClick, header, noDelete, noAdd, name, pageSize, toForm, fromForm, onSaved }: {
  toForm?: (t: T) => Record<string, unknown>; fromForm?: (v: Record<string, unknown>, orig: T) => T; onSaved?: (item: T, isNew: boolean) => void;
  coll: Coll; title: string; sub?: ReactNode; items: T[]; columns: ColumnDef<T, any>[]; fields: FieldDef[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  makeNew: () => T; searchText: (r: T) => string; filters?: ReactNode; addLabel?: string; exportName?: string; exportRow?: (r: T) => Record<string, string | number>;
  rowActions?: (r: T) => MenuItem[]; onRowClick?: (r: T) => void; header?: ReactNode; noDelete?: boolean; noAdd?: boolean; name: (r: T) => string; pageSize?: number;
}) {
  const { upsert, remove, toast } = useApp();
  const [edit, setEdit] = useState<T | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [del, setDel] = useState<T | null>(null);
  const cols = useMemo<ColumnDef<T, any>[]>(() => [ // eslint-disable-line @typescript-eslint/no-explicit-any
    ...columns,
    {
      id: "_a", header: "", enableSorting: false,
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()} className="flex justify-end">
          <Dropdown trigger={<span className="grid h-8 w-8 place-items-center rounded-lg text-ink3 hover:bg-slate-100"><MoreHorizontal size={16} /></span>}
            items={[...(rowActions?.(row.original) ?? []), { label: "Редактировать", icon: Pencil, onClick: () => { setIsNew(false); setEdit(row.original); } }, { label: "Удалить", icon: Trash2, danger: true, hidden: noDelete, onClick: () => setDel(row.original) }]} />
        </div>
      ),
    },
  ], [columns, rowActions, noDelete]);
  return (
    <>
      <PageHeader title={title} sub={sub} actions={<>{header}{!noAdd && <Button variant="primary" icon={Plus} onClick={() => { setIsNew(true); setEdit(makeNew()); }}>{addLabel}</Button>}</>} />
      <DataTable data={items} columns={cols} searchText={searchText} filters={filters} exportName={exportName} exportRow={exportRow} onRowClick={onRowClick} pageSize={pageSize} />
      <FormModal<FieldValues> open={!!edit} onClose={() => setEdit(null)} title={isNew ? addLabel : "Редактирование"} sub={edit ? name(edit) : undefined} fields={fields}
        initial={(edit ? (toForm ? toForm(edit) : edit) : {}) as FieldValues}
        onSubmit={(v) => {
          if (!edit) return;
          const saved = (fromForm ? fromForm(v, edit) : { ...edit, ...v, id: edit.id }) as T;
          upsert(coll, saved);
          onSaved?.(saved, isNew);
          toast(isNew ? "Запись добавлена" : "Изменения сохранены", "success", String(v[fields[0].name] ?? ""));
          setEdit(null);
        }} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Удалить запись?" text={del ? `«${name(del)}» будет удалена без возможности восстановления.` : ""}
        onConfirm={() => { if (del) { remove(coll, del.id); toast("Запись удалена", "info", name(del)); } }} />
    </>
  );
}
