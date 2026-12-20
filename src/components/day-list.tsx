"use client";

import { Fragment, useState } from "react";
import { formatMoney } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import type { TableName } from "@/lib/types";
import { useShop } from "./app-gate";
import { Message, Ur } from "./ui";

export type DayRow = {
  id: string;
  name: string;
  /** Line under the name on phones, for the columns that do not fit there. */
  detail: string;
  cells: string[];
  amount: number;
  table?: TableName;
};
export type Column = { label: string; ur: string; number?: boolean; total?: string; phone?: boolean };

/** A ruled page of entries. On phones, tapping a line shows its buttons. */
export function DayList({ rows, table, nameHead = { label: "Client", ur: "کلائنٹ" }, columns, empty, total, onEdit, onRemoved }: {
  rows: DayRow[];
  table: TableName;
  nameHead?: { label: string; ur: string };
  columns: Column[];
  empty: string;
  total: { label: string; amount: number };
  onEdit: (id: string) => void;
  onRemoved: (id: string) => void;
}) {
  const { remove } = useLedger();
  const { role } = useShop();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  async function del(row: DayRow) {
    if (!window.confirm(`${row.name} ki ${formatMoney(row.amount)} wali entry mitayein?`)) return;
    const failed = await remove(row.table ?? table, row.id);
    setError(failed);
    if (!failed) onRemoved(row.id);
  }
  const buttons = (r: DayRow) => (
    <div className="flex justify-end gap-2">
      <button className="btn-outline max-sm:flex-1" aria-label={`${r.name} ki entry badlein`} onClick={() => { setOpen(null); onEdit(r.id); }}>Badlo</button>
      {role === "owner" && <button className="btn-outline max-sm:flex-1" aria-label={`${r.name} ki entry mitayein`} onClick={() => del(r)}>Mitao</button>}
    </div>
  );
  const cls = (c: Column) => `${c.number ? "n" : "text-left"} ${c.phone ? "" : "max-sm:hidden"}`;

  return (
    <div className="space-y-2">
      {error && <Message error>{error}</Message>}
      <div className="overflow-x-auto">
        <table className="ledger">
          <thead>
            <tr>
              <th className="text-left">{nameHead.label} <Ur className="block font-normal">{nameHead.ur}</Ur></th>
              {columns.map((c) => <th key={c.label} className={cls(c)}>{c.label} <Ur className="block font-normal">{c.ur}</Ur></th>)}
              <th className="n">Raqam <Ur className="block font-normal">رقم</Ur></th>
              <th className="max-sm:hidden"><span className="sr-only">Badlo ya mitao</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr>
                  <td className="font-semibold">
                    <span className="max-sm:hidden">{r.name}</span>
                    <button className="w-full cursor-pointer text-left sm:hidden" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                      <span className="text-sm text-link underline underline-offset-2">{r.name}</span>
                      <span className="block font-normal text-muted">{r.detail}</span>
                    </button>
                  </td>
                  {r.cells.map((c, i) => <td key={columns[i].label} className={cls(columns[i])}>{c}</td>)}
                  <td className="n font-bold">{formatMoney(r.amount)}</td>
                  <td className="max-sm:hidden">{buttons(r)}</td>
                </tr>
                {open === r.id && <tr className="sm:hidden"><td colSpan={columns.length + 2}>{buttons(r)}</td></tr>}
              </Fragment>
            ))}
            {rows.length === 0 && <tr><td colSpan={columns.length + 3} className="py-6 text-center text-muted">{empty}</td></tr>}
          </tbody>
          <tfoot>
            <tr>
              <td>{total.label}</td>
              {columns.map((c) => <td key={c.label} className={cls(c)}>{c.total}</td>)}
              <td className="n">{formatMoney(total.amount)}</td>
              <td className="max-sm:hidden" />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
