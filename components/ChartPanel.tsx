"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PipelineResult } from "@/lib/pyodide";

type ChartType = "bar" | "line" | "histogram";

const inputCls =
  "rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white outline-none focus:border-emerald-500";

function isNumericDtype(dtype: string): boolean {
  const d = dtype.toLowerCase();
  return d.startsWith("int") || d.startsWith("uint") || d.startsWith("float");
}

export function buildHistogram(
  values: number[],
  binCount = 10,
): { name: string; valor: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ name: String(min), valor: values.length }];
  const width = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, i) => ({
    name: `${(min + i * width).toFixed(1)}–${(min + (i + 1) * width).toFixed(1)}`,
    valor: 0,
  }));
  for (const v of values) {
    const idx = Math.min(Math.floor((v - min) / width), binCount - 1);
    bins[idx].valor++;
  }
  return bins;
}

export default function ChartPanel({ data }: { data: PipelineResult }) {
  const numericColumns = data.columns.filter((_, i) => isNumericDtype(data.dtypes[i]));
  const [type, setType] = useState<ChartType>("bar");
  const [xCol, setXCol] = useState("");
  const [yCol, setYCol] = useState("");

  const x = data.columns.includes(xCol) ? xCol : data.columns[0] ?? "";
  const y = numericColumns.includes(yCol) ? yCol : numericColumns[0] ?? "";

  const chartData = useMemo(() => {
    if (!y) return [];
    const xi = data.columns.indexOf(x);
    const yi = data.columns.indexOf(y);
    if (type === "histogram") {
      const values = data.rows
        .map((r) => r[yi])
        .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      return buildHistogram(values);
    }
    return data.rows
      .filter((r) => typeof r[yi] === "number")
      .map((r) => ({ name: String(r[xi] ?? "—"), valor: r[yi] as number }));
  }, [data, type, x, y]);

  if (numericColumns.length === 0) {
    return (
      <p className="p-4 text-sm text-slate-500">
        No hay columnas numéricas que graficar. Convierte alguna columna a número primero.
      </p>
    );
  }

  const truncated = data.shape[0] > data.rows.length;

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as ChartType)}>
          <option value="bar">Barras</option>
          <option value="line">Líneas</option>
          <option value="histogram">Histograma</option>
        </select>
        {type !== "histogram" && (
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            Eje X
            <select className={inputCls} value={x} onChange={(e) => setXCol(e.target.value)}>
              {data.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-1.5 text-xs text-slate-400">
          {type === "histogram" ? "Columna" : "Eje Y"}
          <select className={inputCls} value={y} onChange={(e) => setYCol(e.target.value)}>
            {numericColumns.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {truncated && (
          <span className="text-[11px] text-amber-400/80">
            Graficando las primeras {data.rows.length} filas — agrupa o resume antes para ver el total.
          </span>
        )}
      </div>

      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          {type === "line" ? (
            <LineChart data={chartData}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }}
                labelStyle={{ color: "#e2e8f0" }}
              />
              <Line type="monotone" dataKey="valor" stroke="#34d399" dot={false} strokeWidth={2} />
            </LineChart>
          ) : (
            <BarChart data={chartData}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }}
                labelStyle={{ color: "#e2e8f0" }}
                cursor={{ fill: "rgba(52, 211, 153, 0.08)" }}
              />
              <Bar dataKey="valor" fill="#34d399" radius={[3, 3, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
