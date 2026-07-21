"use client";

import type { TableData } from "@/lib/pyodide";

export default function StatsTable({ data }: { data: TableData }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>
          {data.columns.map((c) => (
            <th key={c} className="border-b border-slate-700 px-2 py-1.5 text-left font-semibold text-white">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.rows.map((row, ri) => (
          <tr key={ri} className="odd:bg-slate-950/60">
            {row.map((cell, ci) => (
              <td key={ci} className="px-2 py-1.5 text-slate-300">
                {cell === null || cell === undefined ? (
                  <span className="text-slate-600">—</span>
                ) : typeof cell === "number" ? (
                  <span className="font-mono text-emerald-200/90">{cell.toLocaleString("es-ES")}</span>
                ) : (
                  String(cell)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
