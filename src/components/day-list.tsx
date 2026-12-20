"use client";

import { useState, type ReactNode } from "react";
import { formatMoney } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import type { TableName } from "@/lib/types";
import { useShop } from "./app-gate";
import { Message, Ur } from "./ui";

export type DayRow = {
  id: string;
  name: string;
  /** One line under the name, used on phones. */
  detail: string;
  /** Text for each of the columns, used on wide screens. */
  cells: string[];
  amount: number;
  table?: TableName;
};
export type Column = { label: string; ur: string; number?: boolean; total?: string };

/** Entries with edit and delete (owner only): a table on wide screens, cards on phones. */
export function DayList({ rows, table, columns, empty, total, onEdit, onRemoved }: {
  rows: DayRow[];
  table: TableName;
  columns: Column[];
  empty: string;
  total: { label: string; amount: number };
  onEdit: (id: string) => void;
  onRemoved: (id: string) => void;
}) {
  const { remove } = useLedger();
  const { role } = useShop();
  const [error, setError] = useState<string | null>(null);

  async function del(row: DayRow) {
    if (!window.confirm(`${row.name} ki ${formatMoney(row.amount)} wali entry mitayein?`)) return;
    const failed = await remove(row.table ?? table, row.id);
    setError(failed);
    if (!failed) onRemoved(row.id);
  }
  const buttons = (r: DayRow): ReactNode => (
    <>
      <button className="btn-outline flex-1" aria-label={`${r.name} ki entry badlein`} onClick={() => onEdit(r.id)}>Badlo</button>
      {role === "owner" && <button className="btn-outline flex-1" aria-label={`${r.name} ki entry mitayein`} onClick={() => del(r)}>Mitao</button>}
    </>
  );
  const head = (label: string, ur: string, number?: boolean) => (
    <th key={label} className={`px-3 py-2 ${number ? "text-right" : "text-left"}`}>{label} <Ur className="block text-sm font-normal">{ur}</Ur></th>
  );

  if (!rows.length) return <p className="card text-center text-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card">
      {error && <div className="p-4"><Message error>{error}</Message></div>}

      <table className="w-full border-collapse tabular-nums max-sm:hidden">
        <thead className="bg-brand text-white">
          <tr>
            {head("Client", "کلائنٹ")}
            {columns.map((c) => head(c.label, c.ur, c.number))}
            {head("Raqam", "رقم", true)}
            <th><span className="sr-only">Badlo ya mitao</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line">
              <td className="px-3 py-2 font-semibold">{r.name}</td>
              {r.cells.map((c, i) => <td key={columns[i].label} className={`px-3 py-2 ${columns[i].number ? "text-right" : ""}`}>{c}</td>)}
              <td className="px-3 py-2 text-right text-lg font-bold">{formatMoney(r.amount)}</td>
              <td className="px-3 py-2"><div className="flex justify-end gap-2 *:flex-none">{buttons(r)}</div></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-lg font-bold">
            <td className="px-3 py-3">{total.label}</td>
            {columns.map((c) => <td key={c.label} className="px-3 py-3 text-right">{c.total}</td>)}
            <td className="px-3 py-3 text-right">{formatMoney(total.amount)}</td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="sm:hidden">
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.name}</p>
                  <p className="text-sm text-muted">{r.detail}</p>
                </div>
                <span className="text-lg font-bold tabular-nums">{formatMoney(r.amount)}</span>
              </div>
              <div className="flex gap-2">{buttons(r)}</div>
            </li>
          ))}
        </ul>
        <p className="flex justify-between gap-3 border-t-2 border-line p-3 text-lg font-bold tabular-nums">
          <span>{total.label}</span>
          {columns.map((c) => c.total && <span key={c.label}>{c.total}</span>)}
          <span>{formatMoney(total.amount)}</span>
        </p>
      </div>
    </div>
  );
}
