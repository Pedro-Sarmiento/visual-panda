"use client";

import { useEffect, useRef, useState } from "react";
import type { Operation } from "@/lib/operations";
import type { PipelineResult } from "@/lib/pyodide";

function dtypeBadge(dtype: string): { label: string; cls: string } {
  const d = dtype.toLowerCase();
  if (d.startsWith("int") || d.startsWith("uint"))
    return { label: "entero", cls: "bg-sky-500/15 text-sky-300" };
  if (d.startsWith("float")) return { label: "número", cls: "bg-sky-500/15 text-sky-300" };
  if (d.startsWith("datetime")) return { label: "fecha", cls: "bg-violet-500/15 text-violet-300" };
  if (d.startsWith("bool")) return { label: "lógico", cls: "bg-amber-500/15 text-amber-300" };
  if (d === "category") return { label: "categoría", cls: "bg-pink-500/15 text-pink-300" };
  return { label: "texto", cls: "bg-slate-500/20 text-slate-300" };
}

type Props = {
  data: PipelineResult;
  /** Acciones rápidas desde la cabecera de columna (ordenar, contar, eliminar…). */
  onQuickOp: (op: Operation) => void;
};

export default function DataTable({ data, onQuickOp }: Props) {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null); // "fila:columna"
  const drag = useRef<{ column: string; startX: number; startWidth: number } | null>(null);

  // La celda expandida se pliega con Escape, igual que un menú.
  useEffect(() => {
    if (!expanded) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setExpanded(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded]);

  // Si cambian los datos (nuevo paso), lo expandido ya no existe.
  const [prevData, setPrevData] = useState(data);
  if (prevData !== data) {
    setPrevData(data);
    setExpanded(null);
  }

  function startResize(e: React.MouseEvent, column: string) {
    e.preventDefault();
    e.stopPropagation();
    const th = (e.target as HTMLElement).closest("th");
    drag.current = { column, startX: e.clientX, startWidth: th?.offsetWidth ?? 150 };
    function onMove(ev: MouseEvent) {
      if (!drag.current) return;
      const w = Math.max(60, drag.current.startWidth + ev.clientX - drag.current.startX);
      setWidths((prev) => ({ ...prev, [drag.current!.column]: w }));
    }
    function onUp() {
      drag.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function colStyle(c: string): React.CSSProperties | undefined {
    const w = widths[c];
    return w ? { width: w, minWidth: w, maxWidth: w } : undefined;
  }

  const shown = data.rows.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-slate-900">
            <tr>
              <th className="border-b border-slate-700 px-3 py-2 text-left font-normal text-slate-600">
                #
              </th>
              {data.columns.map((c, i) => {
                const badge = dtypeBadge(data.dtypes[i]);
                return (
                  <th
                    key={c}
                    style={colStyle(c)}
                    className="relative border-b border-slate-700 px-3 py-2 text-left align-top"
                  >
                    <button
                      type="button"
                      onClick={() => setMenuFor(menuFor === c ? null : c)}
                      title="Acciones de columna"
                      className="block w-full cursor-pointer truncate text-left font-semibold text-white hover:text-emerald-300"
                    >
                      {c} <span className="text-slate-600">▾</span>
                    </button>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {data.nulls[i] > 0 && (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                          {data.nulls[i]} vacíos
                        </span>
                      )}
                    </div>
                    {menuFor === c && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setMenuFor(null)} />
                        <div className="absolute left-0 top-full z-30 mt-1 w-52 rounded-lg border border-slate-700 bg-slate-800 py-1 font-normal shadow-xl">
                          {(
                            [
                              { label: "↑ Ordenar ascendente", op: { kind: "sort", column: c, ascending: true } },
                              { label: "↓ Ordenar descendente", op: { kind: "sort", column: c, ascending: false } },
                              { label: "Contar valores", op: { kind: "valueCounts", column: c } },
                              { label: "Eliminar columna", op: { kind: "drop", columns: [c] } },
                            ] as { label: string; op: Operation }[]
                          ).map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => {
                                setMenuFor(null);
                                onQuickOp(item.op);
                              }}
                              className="block w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-emerald-500/15 hover:text-white"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <span
                      onMouseDown={(e) => startResize(e, c)}
                      title="Arrastra para cambiar el ancho"
                      className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize select-none hover:bg-emerald-400/40"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, ri) => (
              <tr key={ri} className="odd:bg-slate-900/40 hover:bg-emerald-500/5">
                <td className="px-3 py-1.5 font-mono text-xs text-slate-600">{ri + 1}</td>
                {row.map((cellValue, ci) => {
                  const c = data.columns[ci];
                  const key = `${ri}:${ci}`;
                  const isExpanded = expanded === key;
                  return (
                    <td
                      key={ci}
                      style={colStyle(c)}
                      onClick={() => setExpanded(isExpanded ? null : key)}
                      title={isExpanded ? "Clic para plegar" : "Clic para expandir"}
                      aria-expanded={isExpanded}
                      className={`max-w-64 cursor-pointer px-3 py-1.5 text-slate-300 transition-[background-color,box-shadow] duration-200 ${
                        isExpanded
                          ? "whitespace-pre-wrap break-words rounded-md bg-slate-800/90 shadow-[inset_0_0_0_1px_theme(colors.emerald.500/40%)]"
                          : "truncate"
                      }`}
                    >
                      {cellValue === null || cellValue === undefined ? (
                        <span className="italic text-slate-600">—</span>
                      ) : typeof cellValue === "number" ? (
                        <span className="font-mono text-emerald-200/90">
                          {cellValue.toLocaleString("es-ES")}
                        </span>
                      ) : (
                        String(cellValue)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {shown === 0 && (
              <tr>
                <td colSpan={data.columns.length + 1} className="px-3 py-10 text-center text-slate-500">
                  Ninguna fila coincide — prueba a quitar el último paso.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Mostrando {shown.toLocaleString("es-ES")} de {data.shape[0].toLocaleString("es-ES")} filas ·{" "}
        {data.shape[1]} columnas · clic en una celda para expandirla · arrastra el borde de una
        cabecera para ensancharla
      </p>
    </div>
  );
}
