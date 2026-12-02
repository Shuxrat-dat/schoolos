"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, getFilteredRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button, Card, Dropdown, EmptyState, SearchInput } from "./ui";
import { cn, exportRows } from "@/lib/utils";
import { useApp } from "@/lib/store";

export interface DataTableProps<T> {
  data: T[]; columns: ColumnDef<T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  searchText?: (r: T) => string; searchPlaceholder?: string; filters?: ReactNode; actions?: ReactNode;
  pageSize?: number; onRowClick?: (r: T) => void; exportName?: string; exportRow?: (r: T) => Record<string, string | number>;
  empty?: string; dense?: boolean; initialSort?: SortingState; footer?: ReactNode; rowClass?: (r: T) => string;
}

export function DataTable<T>({ data, columns, searchText, searchPlaceholder, filters, actions, pageSize = 12, onRowClick, exportName, exportRow, empty = "Ничего не найдено", dense, initialSort, footer, rowClass }: DataTableProps<T>) {
  const { toast } = useApp();
  const [q, setQ] = useState("");
  const [sorting, setSorting] = useState<SortingState>(initialSort ?? []);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });
  const rows = useMemo(() => (q && searchText ? data.filter((r) => searchText(r).toLowerCase().includes(q.toLowerCase())) : data), [data, q, searchText]);
  // TanStack Table v8 возвращает немемоизируемые функции; React Compiler корректно пропускает этот компонент.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows, columns, state: { sorting, pagination }, onSortingChange: setSorting, onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), getFilteredRowModel: getFilteredRowModel(),
    autoResetPageIndex: false,
  });
  useEffect(() => { setPagination((p) => ({ ...p, pageIndex: 0 })); }, [q, data.length]);
  const total = rows.length;
  const pc = table.getPageCount();
  const from = total === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const to = Math.min(total, (pagination.pageIndex + 1) * pagination.pageSize);
  const doExport = (kind: "csv" | "xls") => {
    if (!exportRow || !exportName) return;
    const sorted = table.getPrePaginationRowModel().rows.map((r) => exportRow(r.original));
    exportRows(sorted, exportName, kind);
    toast(`Экспорт завершён: ${sorted.length} строк`, "success", `${exportName}.${kind}`);
  };
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        {searchText && <SearchInput value={q} onChange={setQ} placeholder={searchPlaceholder} className="w-full sm:w-64" />}
        {filters}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          {exportRow && (
            <Dropdown trigger={<Button icon={Download}>Экспорт</Button>} items={[
              { label: "CSV (.csv)", icon: FileText, onClick: () => doExport("csv") },
              { label: "Excel (.xls)", icon: FileSpreadsheet, onClick: () => doExport("xls") },
            ]} />
          )}
        </div>
      </div>
      {/* Телефон: каждая строка — карточка «заголовок: значение», без горизонтальной прокрутки. */}
      <ul className="divide-y divide-line2 sm:hidden">
        {table.getRowModel().rows.map((r) => {
          const all = r.getVisibleCells();
          // Заголовок карточки — первая содержательная колонка (не служебный ID/номер).
          const ti = Math.max(0, all.findIndex((c) => { const h = c.column.columnDef.header; return !(typeof h === "string" && /^(id|№|#)$/i.test(h.trim())); }));
          const cells = [all[ti], ...all.filter((_, i) => i !== ti)];
          return (
            <li key={r.id} onClick={onRowClick ? () => onRowClick(r.original) : undefined} className={cn("px-4 py-3", onRowClick && "cursor-pointer active:bg-slate-50", rowClass?.(r.original))}>
              <div className="min-w-0 text-[15px] font-semibold text-ink">{cells[0] && flexRender(cells[0].column.columnDef.cell, cells[0].getContext())}</div>
              {cells.length > 1 && (
                <dl className="mt-2 grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                  {cells.slice(1).map((c) => {
                    const h = c.column.columnDef.header;
                    const label = typeof h === "string" ? h : "";
                    return label ? (
                      <div key={c.id} className="contents"><dt className="truncate text-ink3">{label}</dt><dd className="min-w-0 break-words text-ink">{flexRender(c.column.columnDef.cell, c.getContext())}</dd></div>
                    ) : (
                      <dd key={c.id} className="col-span-2 flex justify-end" onClick={(e) => e.stopPropagation()}>{flexRender(c.column.columnDef.cell, c.getContext())}</dd>
                    );
                  })}
                </dl>
              )}
            </li>
          );
        })}
      </ul>
      {total === 0 && <div className="sm:hidden"><EmptyState title={empty} text="Измените поисковый запрос или фильтры." /></div>}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-max text-left text-sm">
          <thead className="bg-slate-50/70 text-xs font-medium text-ink2">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const can = h.column.getCanSort();
                  const s = h.column.getIsSorted();
                  return (
                    <th key={h.id} className="whitespace-nowrap border-b border-line px-4 py-2.5 font-medium" aria-sort={s === "asc" ? "ascending" : s === "desc" ? "descending" : "none"}>
                      {h.isPlaceholder ? null : can ? (
                        <button onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-ink">
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {s === "asc" ? <ArrowUp size={12} className="text-brand" /> : s === "desc" ? <ArrowDown size={12} className="text-brand" /> : <ArrowUpDown size={12} className="opacity-40" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} onClick={onRowClick ? () => onRowClick(r.original) : undefined}
                className={cn("border-b border-line2 last:border-0 transition hover:bg-slate-50/70", onRowClick && "cursor-pointer", rowClass?.(r.original))}>
                {r.getVisibleCells().map((c) => <td key={c.id} className={cn("px-4 align-middle text-ink", dense ? "py-2" : "py-2.5")}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {total === 0 && <EmptyState title={empty} text="Измените поисковый запрос или фильтры." />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-ink2">
        <span className="tnum">{footer ?? <>Показано {from}–{to} из {total}</>}</span>
        <div className="flex items-center gap-1">
          <button disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} aria-label="Назад" className="grid h-10 w-10 sm:h-7 sm:w-7 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={15} /></button>
          {pageWindow(pagination.pageIndex, pc).map((p, i) => p < 0 ? <span key={i} className="px-1">…</span> : (
            <button key={i} onClick={() => table.setPageIndex(p)} className={cn("tnum h-10 min-w-10 sm:h-7 sm:min-w-7 rounded-md px-1.5 font-medium", p === pagination.pageIndex ? "bg-brand text-white" : "hover:bg-slate-100")}>{p + 1}</button>
          ))}
          <button disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} aria-label="Вперёд" className="grid h-10 w-10 sm:h-7 sm:w-7 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-30"><ChevronRight size={15} /></button>
        </div>
      </div>
    </Card>
  );
}
function pageWindow(cur: number, count: number): number[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const out: number[] = [0];
  const s = Math.max(1, cur - 1), e = Math.min(count - 2, cur + 1);
  if (s > 1) out.push(-1);
  for (let i = s; i <= e; i++) out.push(i);
  if (e < count - 2) out.push(-2);
  out.push(count - 1);
  return out;
}
