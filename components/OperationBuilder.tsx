"use client";

import { useRef, useState } from "react";
import { confirmLargeFile } from "@/lib/files";
import type {
  AggFunc,
  Arith,
  ConvertTarget,
  DatePart,
  FilterOperator,
  Operation,
  RunningWhat,
} from "@/lib/operations";

export type AuxFileInfo = { name: string; columns?: string[] };

type Props = {
  columns: string[];
  dtypes: string[];
  onSubmit: (op: Operation) => void;
  disabled: boolean;
  auxFiles: AuxFileInfo[];
  onAddAuxFile: (file: File) => Promise<void>;
  /** Si se pasa, el formulario edita este paso en vez de crear uno nuevo. */
  initial?: Operation;
  onCancelEdit?: () => void;
};

const OP_KINDS = [
  { value: "filter", label: "Filtrar filas", hint: "Quédate solo con las filas que te interesan" },
  { value: "sort", label: "Ordenar", hint: "Ordena las filas por una columna" },
  { value: "groupby", label: "Agrupar y resumir", hint: "Totales, medias o recuentos por grupo" },
  { value: "pivot", label: "Tabla dinámica", hint: "Cruza dos columnas, como en Excel" },
  { value: "valueCounts", label: "Contar valores", hint: "¿Cuántas veces aparece cada valor?" },
  { value: "merge", label: "Cruzar con otro archivo", hint: "Como un BUSCARV: une por una columna común" },
  { value: "select", label: "Conservar columnas", hint: "Elige qué columnas se quedan" },
  { value: "drop", label: "Eliminar columnas", hint: "Borra columnas que no necesitas" },
  { value: "rename", label: "Renombrar columna", hint: "Dale un nombre mejor a una columna" },
  { value: "dropna", label: "Quitar filas vacías", hint: "Elimina filas con valores que faltan" },
  { value: "fillna", label: "Rellenar vacíos", hint: "Sustituye los valores que faltan" },
  { value: "dropDuplicates", label: "Quitar duplicados", hint: "Elimina filas repetidas" },
  { value: "compute", label: "Columna calculada", hint: "Operaciones matemáticas entre columnas" },
  { value: "conditional", label: "Columna condicional", hint: 'Si se cumple algo → "A", si no → "B"' },
  { value: "datepart", label: "Extraer parte de fecha", hint: "Año, mes, día o día de la semana" },
  { value: "convert", label: "Cambiar tipo", hint: "Texto, número, entero, fecha, verdadero/falso…" },
  { value: "text", label: "Limpiar texto", hint: "Mayúsculas, minúsculas, espacios" },
  { value: "replace", label: "Sustituir valores", hint: "Cambia un valor o un trozo de texto por otro" },
  { value: "round", label: "Redondear", hint: "Limita los decimales de una columna" },
  { value: "running", label: "Acumulado / diferencia", hint: "Suma acumulada, diferencia o % de cambio" },
  { value: "concat", label: "Unir columnas de texto", hint: "Combina dos columnas en una" },
  { value: "limit", label: "Primeras / últimas filas", hint: "head, tail o una muestra aleatoria" },
  { value: "custom", label: "Código pandas propio", hint: "Modo experto: escribe tu propia línea" },
] as const;

type Kind = (typeof OP_KINDS)[number]["value"];

const inputCls =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition-colors focus:border-emerald-500";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-400">{label}</span>
      {children}
    </div>
  );
}

function ColumnSelect({
  value,
  onChange,
  columns,
  anyLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  columns: string[];
  anyLabel?: string;
}) {
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
      {anyLabel !== undefined && <option value="">{anyLabel}</option>}
      {columns.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}

function ColumnChecklist({
  columns,
  selected,
  onChange,
}: {
  columns: string[];
  selected: string[];
  onChange: (cols: string[]) => void;
}) {
  return (
    <div className="flex max-h-40 flex-col gap-1 overflow-auto rounded-lg border border-slate-700 bg-slate-950 p-2">
      {columns.map((c) => (
        <label key={c} className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            className="accent-emerald-500"
            checked={selected.includes(c)}
            onChange={(e) =>
              onChange(e.target.checked ? [...selected, c] : selected.filter((x) => x !== c))
            }
          />
          {c}
        </label>
      ))}
    </div>
  );
}

const COMPARATORS: { value: FilterOperator; label: string }[] = [
  { value: "==", label: "es igual a" },
  { value: "!=", label: "es distinto de" },
  { value: ">", label: "es mayor que" },
  { value: "<", label: "es menor que" },
  { value: ">=", label: "es mayor o igual que" },
  { value: "<=", label: "es menor o igual que" },
  { value: "contains", label: "contiene el texto" },
  { value: "startswith", label: "empieza por" },
  { value: "endswith", label: "termina en" },
  { value: "isnull", label: "está vacío" },
  { value: "notnull", label: "no está vacío" },
];

const AGG_OPTIONS: { value: AggFunc; label: string }[] = [
  { value: "sum", label: "Total (suma)" },
  { value: "mean", label: "Media" },
  { value: "count", label: "Recuento" },
  { value: "min", label: "Mínimo" },
  { value: "max", label: "Máximo" },
];

/** Estado inicial de todos los campos, derivado del paso que se edita (si lo hay). */
function initFields(op?: Operation) {
  const f = {
    kind: (op?.kind ?? "filter") as Kind,
    column: "",
    column2: "",
    column3: "",
    value: "",
    value2: "",
    value3: "",
    name: "",
    multi: [] as string[],
    filterOp: "==" as FilterOperator,
    ascending: true,
    fillStrategy: "value" as "value" | "mean" | "median" | "zero",
    agg: "sum" as AggFunc,
    arith: "+" as Arith,
    rightIsColumn: true,
    convertTo: "number" as ConvertTarget,
    textTransform: "upper" as "upper" | "lower" | "title" | "strip",
    groupCols: [] as string[],
    aggList: [{ target: "", func: "sum" as AggFunc }],
    mergeFile: "",
    mergeHow: "left" as "left" | "inner",
    datePart: "year" as DatePart,
    replaceMode: "exact" as "exact" | "substring",
    limitMode: "head" as "head" | "tail" | "sample",
    runningWhat: "cumsum" as RunningWhat,
  };
  if (!op) return f;
  switch (op.kind) {
    case "filter":
      return { ...f, column: op.column, filterOp: op.op, value: op.value };
    case "sort":
      return { ...f, column: op.column, ascending: op.ascending };
    case "select":
    case "drop":
      return { ...f, multi: op.columns };
    case "rename":
      return { ...f, column: op.column, name: op.to };
    case "dropna":
      return { ...f, column: op.column ?? "" };
    case "fillna":
      return { ...f, column: op.column, fillStrategy: op.strategy, value: op.value };
    case "groupby":
      return { ...f, groupCols: op.by, aggList: op.aggs.map((a) => ({ ...a })) };
    case "pivot":
      return { ...f, column: op.index, column2: op.columns, column3: op.values, agg: op.agg };
    case "valueCounts":
      return { ...f, column: op.column };
    case "merge":
      return { ...f, mergeFile: op.file, column: op.leftOn, value: op.rightOn, mergeHow: op.how };
    case "compute":
      return {
        ...f,
        name: op.name,
        column: op.left,
        arith: op.operator,
        rightIsColumn: op.rightIsColumn,
        column2: op.rightIsColumn ? op.right : "",
        value: op.rightIsColumn ? "" : op.right,
      };
    case "conditional":
      return {
        ...f,
        name: op.name,
        column: op.column,
        filterOp: op.op,
        value: op.value,
        value2: op.ifTrue,
        value3: op.ifFalse,
      };
    case "datepart":
      return { ...f, column: op.column, datePart: op.part, name: op.name };
    case "convert":
      return { ...f, column: op.column, convertTo: op.to };
    case "text":
      return { ...f, column: op.column, textTransform: op.transform };
    case "round":
      return { ...f, column: op.column, value: String(op.decimals) };
    case "replace":
      return { ...f, column: op.column, value: op.find, value2: op.replaceWith, replaceMode: op.mode };
    case "limit":
      return { ...f, limitMode: op.mode, value: String(op.n) };
    case "running":
      return { ...f, column: op.column, runningWhat: op.what, name: op.name };
    case "concat":
      return { ...f, name: op.name, column: op.left, column2: op.right, value: op.sep };
    case "custom":
      return { ...f, value: op.code };
    case "dropDuplicates":
      return f;
  }
}

export default function OperationBuilder({
  columns,
  dtypes,
  onSubmit,
  disabled,
  auxFiles,
  onAddAuxFile,
  initial,
  onCancelEdit,
}: Props) {
  const [fields, setFields] = useState(() => initFields(initial));
  const auxInputRef = useRef<HTMLInputElement>(null);
  const [auxLoading, setAuxLoading] = useState(false);

  const numericColumns = columns.filter((_, i) => {
    const d = dtypes[i]?.toLowerCase() ?? "";
    return d.startsWith("int") || d.startsWith("uint") || d.startsWith("float");
  });

  function set<K extends keyof typeof fields>(key: K, val: (typeof fields)[K]) {
    setFields((prev) => ({ ...prev, [key]: val }));
  }

  const kind = fields.kind;
  const col = (v: string) => v || columns[0] || "";
  const numCol = (v: string) => v || numericColumns[0] || columns[0] || "";
  const needsValue = !["isnull", "notnull"].includes(fields.filterOp);
  const selectedAux = auxFiles.find((a) => a.name === (fields.mergeFile || auxFiles[0]?.name));

  function buildOp(): Operation | null {
    switch (kind) {
      case "filter":
        if (needsValue && fields.value.trim() === "") return null;
        return { kind, column: col(fields.column), op: fields.filterOp, value: fields.value };
      case "sort":
        return { kind, column: col(fields.column), ascending: fields.ascending };
      case "select":
      case "drop":
        return fields.multi.length ? { kind, columns: fields.multi } : null;
      case "rename":
        return fields.name.trim() ? { kind, column: col(fields.column), to: fields.name.trim() } : null;
      case "dropDuplicates":
        return { kind };
      case "dropna":
        return { kind, column: fields.column || null };
      case "fillna":
        if (fields.fillStrategy === "value" && fields.value.trim() === "") return null;
        return { kind, column: col(fields.column), strategy: fields.fillStrategy, value: fields.value };
      case "groupby": {
        if (!fields.groupCols.length) return null;
        const aggs = fields.aggList
          .map((a) => ({ target: a.target || numericColumns[0] || columns[0] || "", func: a.func }))
          .filter((a) => a.target);
        return aggs.length ? { kind, by: fields.groupCols, aggs } : null;
      }
      case "pivot":
        return {
          kind,
          index: col(fields.column),
          columns: fields.column2 || columns[1] || columns[0] || "",
          values: fields.column3 || numericColumns[0] || columns[0] || "",
          agg: fields.agg,
        };
      case "valueCounts":
        return { kind, column: col(fields.column) };
      case "merge": {
        const file = fields.mergeFile || auxFiles[0]?.name;
        if (!file || !fields.value.trim()) return null;
        return {
          kind,
          file,
          leftOn: col(fields.column),
          rightOn: fields.value.trim(),
          how: fields.mergeHow,
        };
      }
      case "compute": {
        if (!fields.name.trim()) return null;
        if (!fields.rightIsColumn && !/^-?\d+(\.\d+)?$/.test(fields.value.trim())) return null;
        return {
          kind,
          name: fields.name.trim(),
          left: numCol(fields.column),
          operator: fields.arith,
          right: fields.rightIsColumn ? numCol(fields.column2) : fields.value.trim(),
          rightIsColumn: fields.rightIsColumn,
        };
      }
      case "conditional": {
        if (!fields.name.trim()) return null;
        if (needsValue && fields.value.trim() === "") return null;
        if (!fields.value2.trim() || !fields.value3.trim()) return null;
        return {
          kind,
          name: fields.name.trim(),
          column: col(fields.column),
          op: fields.filterOp,
          value: fields.value,
          ifTrue: fields.value2,
          ifFalse: fields.value3,
        };
      }
      case "datepart": {
        const c = col(fields.column);
        return { kind, column: c, part: fields.datePart, name: fields.name.trim() || `${c}_${fields.datePart}` };
      }
      case "convert":
        return { kind, column: col(fields.column), to: fields.convertTo };
      case "text":
        return { kind, column: col(fields.column), transform: fields.textTransform };
      case "round": {
        const d = parseInt(fields.value, 10);
        return Number.isFinite(d) && d >= 0 ? { kind, column: numCol(fields.column), decimals: d } : null;
      }
      case "replace":
        if (fields.value.trim() === "") return null;
        return {
          kind,
          column: col(fields.column),
          find: fields.value,
          replaceWith: fields.value2,
          mode: fields.replaceMode,
        };
      case "limit": {
        const n = parseInt(fields.value, 10);
        return Number.isFinite(n) && n > 0 ? { kind, mode: fields.limitMode, n } : null;
      }
      case "running": {
        const c = numCol(fields.column);
        return { kind, column: c, what: fields.runningWhat, name: fields.name.trim() || `${c}_${fields.runningWhat}` };
      }
      case "concat":
        return fields.name.trim()
          ? {
              kind,
              name: fields.name.trim(),
              left: col(fields.column),
              right: fields.column2 || columns[1] || columns[0] || "",
              sep: fields.value,
            }
          : null;
      case "custom": {
        const code = fields.value.trim();
        return code.length > 0 ? { kind, code } : null;
      }
    }
  }

  const ready = buildOp() !== null;

  function handleSubmit() {
    const op = buildOp();
    if (!op) return;
    onSubmit(op);
    if (!initial) setFields((prev) => ({ ...initFields(), kind: prev.kind }));
  }

  async function handleAuxFile(file: File | undefined) {
    if (!file) return;
    if (!confirmLargeFile(file)) return;
    setAuxLoading(true);
    try {
      await onAddAuxFile(file);
      set("mergeFile", file.name);
    } finally {
      setAuxLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label="¿Qué quieres hacer?">
        <select
          className={inputCls}
          value={kind}
          onChange={(e) => setFields({ ...initFields(), kind: e.target.value as Kind })}
        >
          {OP_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </Field>
      <p className="-mt-2 text-xs text-slate-500">{OP_KINDS.find((k) => k.value === kind)?.hint}</p>

      {kind === "filter" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Condición">
            <select
              className={inputCls}
              value={fields.filterOp}
              onChange={(e) => set("filterOp", e.target.value as FilterOperator)}
            >
              {COMPARATORS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          {needsValue && (
            <Field label="Valor">
              <input
                className={inputCls}
                value={fields.value}
                onChange={(e) => set("value", e.target.value)}
                placeholder="ej. 30 o Madrid"
              />
            </Field>
          )}
        </>
      )}

      {kind === "sort" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Dirección">
            <select
              className={inputCls}
              value={fields.ascending ? "asc" : "desc"}
              onChange={(e) => set("ascending", e.target.value === "asc")}
            >
              <option value="asc">Ascendente (A→Z, menor→mayor)</option>
              <option value="desc">Descendente (Z→A, mayor→menor)</option>
            </select>
          </Field>
        </>
      )}

      {kind === "groupby" && (
        <>
          <Field label="Agrupar por (una o varias columnas)">
            <ColumnChecklist
              columns={columns}
              selected={fields.groupCols}
              onChange={(v) => set("groupCols", v)}
            />
          </Field>
          <Field label="Métricas">
            <div className="flex flex-col gap-2">
              {fields.aggList.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select
                    className={inputCls}
                    value={a.func}
                    onChange={(e) => {
                      const next = [...fields.aggList];
                      next[i] = { ...a, func: e.target.value as AggFunc };
                      set("aggList", next);
                    }}
                  >
                    {AGG_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-slate-500">de</span>
                  <select
                    className={inputCls}
                    value={a.target || numericColumns[0] || columns[0] || ""}
                    onChange={(e) => {
                      const next = [...fields.aggList];
                      next[i] = { ...a, target: e.target.value };
                      set("aggList", next);
                    }}
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {fields.aggList.length > 1 && (
                    <button
                      type="button"
                      aria-label="Quitar métrica"
                      onClick={() => set("aggList", fields.aggList.filter((_, j) => j !== i))}
                      className="shrink-0 rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => set("aggList", [...fields.aggList, { target: "", func: "sum" }])}
                className="self-start text-xs text-emerald-400 hover:underline"
              >
                + añadir otra métrica
              </button>
            </div>
          </Field>
        </>
      )}

      {kind === "pivot" && (
        <>
          <Field label="Filas (índice)">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Columnas">
            <ColumnSelect
              value={fields.column2 || columns[1] || columns[0] || ""}
              onChange={(v) => set("column2", v)}
              columns={columns}
            />
          </Field>
          <Field label="Valores">
            <ColumnSelect
              value={fields.column3 || numericColumns[0] || columns[0] || ""}
              onChange={(v) => set("column3", v)}
              columns={columns}
            />
          </Field>
          <Field label="Resumir con">
            <select className={inputCls} value={fields.agg} onChange={(e) => set("agg", e.target.value as AggFunc)}>
              {AGG_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}

      {kind === "valueCounts" && (
        <Field label="Columna">
          <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
        </Field>
      )}

      {kind === "merge" && (
        <>
          <Field label="Segundo archivo">
            <div className="flex flex-col gap-2">
              {auxFiles.length > 0 && (
                <select
                  className={inputCls}
                  value={fields.mergeFile || auxFiles[0]?.name || ""}
                  onChange={(e) => set("mergeFile", e.target.value)}
                >
                  {auxFiles.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => auxInputRef.current?.click()}
                disabled={auxLoading}
                className="rounded-lg border border-dashed border-slate-700 px-3 py-2 text-xs text-slate-400 hover:border-emerald-500/60 hover:text-white"
              >
                {auxLoading ? "Cargando…" : "Añadir CSV o Excel…"}
              </button>
              <input
                ref={auxInputRef}
                type="file"
                accept=".csv,.txt,.xlsx,.xls"
                className="hidden"
                onChange={(e) => handleAuxFile(e.target.files?.[0])}
              />
            </div>
          </Field>
          {(fields.mergeFile || auxFiles.length > 0) && (
            <>
              <Field label="Columna en mi tabla">
                <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
              </Field>
              <Field label="Columna en el otro archivo">
                {selectedAux?.columns ? (
                  <ColumnSelect
                    value={fields.value || selectedAux.columns[0] || ""}
                    onChange={(v) => set("value", v)}
                    columns={selectedAux.columns}
                  />
                ) : (
                  <input
                    className={inputCls}
                    value={fields.value}
                    onChange={(e) => set("value", e.target.value)}
                    placeholder="nombre de la columna"
                  />
                )}
              </Field>
              <Field label="¿Qué filas conservar?">
                <select
                  className={inputCls}
                  value={fields.mergeHow}
                  onChange={(e) => set("mergeHow", e.target.value as "left" | "inner")}
                >
                  <option value="left">Todas mis filas (aunque no haya coincidencia)</option>
                  <option value="inner">Solo las que coinciden en ambos</option>
                </select>
              </Field>
            </>
          )}
        </>
      )}

      {(kind === "select" || kind === "drop") && (
        <Field label={kind === "select" ? "Columnas a conservar" : "Columnas a eliminar"}>
          <ColumnChecklist columns={columns} selected={fields.multi} onChange={(v) => set("multi", v)} />
        </Field>
      )}

      {kind === "rename" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Nuevo nombre">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="nuevo_nombre"
            />
          </Field>
        </>
      )}

      {kind === "dropna" && (
        <Field label="Mirar solo la columna (opcional)">
          <ColumnSelect
            value={fields.column}
            onChange={(v) => set("column", v)}
            columns={columns}
            anyLabel="Cualquier columna"
          />
        </Field>
      )}

      {kind === "fillna" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Rellenar con">
            <select
              className={inputCls}
              value={fields.fillStrategy}
              onChange={(e) => set("fillStrategy", e.target.value as typeof fields.fillStrategy)}
            >
              <option value="value">Un valor concreto…</option>
              <option value="zero">Cero</option>
              <option value="mean">La media de la columna (solo números)</option>
              <option value="median">La mediana de la columna (solo números)</option>
            </select>
          </Field>
          {fields.fillStrategy === "value" && (
            <Field label="Valor">
              <input
                className={inputCls}
                value={fields.value}
                onChange={(e) => set("value", e.target.value)}
                placeholder="ej. 0 o Desconocido"
              />
            </Field>
          )}
        </>
      )}

      {kind === "compute" && (
        <>
          <Field label="Nombre de la nueva columna">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="ej. total"
            />
          </Field>
          <Field label="Primera columna">
            <ColumnSelect value={numCol(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Operación">
            <select className={inputCls} value={fields.arith} onChange={(e) => set("arith", e.target.value as Arith)}>
              <option value="+">+ sumar</option>
              <option value="-">− restar</option>
              <option value="*">× multiplicar</option>
              <option value="/">÷ dividir</option>
            </select>
          </Field>
          <Field label="Con">
            <select
              className={inputCls}
              value={fields.rightIsColumn ? "column" : "number"}
              onChange={(e) => set("rightIsColumn", e.target.value === "column")}
            >
              <option value="column">Otra columna</option>
              <option value="number">Un número</option>
            </select>
          </Field>
          {fields.rightIsColumn ? (
            <Field label="Segunda columna">
              <ColumnSelect value={numCol(fields.column2)} onChange={(v) => set("column2", v)} columns={columns} />
            </Field>
          ) : (
            <Field label="Número">
              <input
                className={inputCls}
                value={fields.value}
                onChange={(e) => set("value", e.target.value)}
                placeholder="ej. 1.21"
                inputMode="decimal"
              />
            </Field>
          )}
        </>
      )}

      {kind === "conditional" && (
        <>
          <Field label="Nombre de la nueva columna">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="ej. nivel"
            />
          </Field>
          <Field label="Si la columna…">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Condición">
            <select
              className={inputCls}
              value={fields.filterOp}
              onChange={(e) => set("filterOp", e.target.value as FilterOperator)}
            >
              {COMPARATORS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          {needsValue && (
            <Field label="Valor de la condición">
              <input
                className={inputCls}
                value={fields.value}
                onChange={(e) => set("value", e.target.value)}
                placeholder="ej. 50000"
              />
            </Field>
          )}
          <Field label="Entonces escribir">
            <input
              className={inputCls}
              value={fields.value2}
              onChange={(e) => set("value2", e.target.value)}
              placeholder='ej. "alto"'
            />
          </Field>
          <Field label="Si no, escribir">
            <input
              className={inputCls}
              value={fields.value3}
              onChange={(e) => set("value3", e.target.value)}
              placeholder='ej. "normal"'
            />
          </Field>
        </>
      )}

      {kind === "datepart" && (
        <>
          <Field label="Columna de fecha">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Extraer">
            <select
              className={inputCls}
              value={fields.datePart}
              onChange={(e) => set("datePart", e.target.value as DatePart)}
            >
              <option value="year">Año</option>
              <option value="month">Mes</option>
              <option value="day">Día</option>
              <option value="weekday">Día de la semana</option>
            </select>
          </Field>
          <Field label="Nombre de la nueva columna (opcional)">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={`${col(fields.column)}_${fields.datePart}`}
            />
          </Field>
        </>
      )}

      {kind === "convert" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Convertir a">
            <select
              className={inputCls}
              value={fields.convertTo}
              onChange={(e) => set("convertTo", e.target.value as typeof fields.convertTo)}
            >
              <option value="number">Número (con decimales)</option>
              <option value="integer">Número entero</option>
              <option value="text">Texto</option>
              <option value="datetime">Fecha</option>
              <option value="boolean">Verdadero / falso</option>
              <option value="category">Categoría (ahorra memoria)</option>
            </select>
          </Field>
        </>
      )}

      {kind === "text" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Transformación">
            <select
              className={inputCls}
              value={fields.textTransform}
              onChange={(e) => set("textTransform", e.target.value as typeof fields.textTransform)}
            >
              <option value="upper">MAYÚSCULAS</option>
              <option value="lower">minúsculas</option>
              <option value="title">Tipo Título</option>
              <option value="strip">Quitar espacios alrededor</option>
            </select>
          </Field>
        </>
      )}

      {kind === "replace" && (
        <>
          <Field label="Columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Modo">
            <select
              className={inputCls}
              value={fields.replaceMode}
              onChange={(e) => set("replaceMode", e.target.value as typeof fields.replaceMode)}
            >
              <option value="exact">El valor completo exacto</option>
              <option value="substring">Un trozo del texto</option>
            </select>
          </Field>
          <Field label="Buscar">
            <input
              className={inputCls}
              value={fields.value}
              onChange={(e) => set("value", e.target.value)}
              placeholder="ej. N/A"
            />
          </Field>
          <Field label="Sustituir por">
            <input
              className={inputCls}
              value={fields.value2}
              onChange={(e) => set("value2", e.target.value)}
              placeholder="ej. Desconocido (puede ir vacío)"
            />
          </Field>
        </>
      )}

      {kind === "round" && (
        <>
          <Field label="Columna (numérica)">
            <ColumnSelect value={numCol(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Decimales">
            <input
              className={inputCls}
              value={fields.value}
              onChange={(e) => set("value", e.target.value)}
              placeholder="ej. 2"
              inputMode="numeric"
            />
          </Field>
        </>
      )}

      {kind === "running" && (
        <>
          <Field label="Columna (numérica)">
            <ColumnSelect value={numCol(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Cálculo">
            <select
              className={inputCls}
              value={fields.runningWhat}
              onChange={(e) => set("runningWhat", e.target.value as RunningWhat)}
            >
              <option value="cumsum">Suma acumulada</option>
              <option value="diff">Diferencia con la fila anterior</option>
              <option value="pct_change">% de cambio respecto a la fila anterior</option>
            </select>
          </Field>
          <Field label="Nombre de la nueva columna (opcional)">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={`${numCol(fields.column)}_${fields.runningWhat}`}
            />
          </Field>
        </>
      )}

      {kind === "concat" && (
        <>
          <Field label="Nombre de la nueva columna">
            <input
              className={inputCls}
              value={fields.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="ej. nombre_completo"
            />
          </Field>
          <Field label="Primera columna">
            <ColumnSelect value={col(fields.column)} onChange={(v) => set("column", v)} columns={columns} />
          </Field>
          <Field label="Segunda columna">
            <ColumnSelect
              value={fields.column2 || columns[1] || columns[0] || ""}
              onChange={(v) => set("column2", v)}
              columns={columns}
            />
          </Field>
          <Field label="Separador">
            <input
              className={inputCls}
              value={fields.value}
              onChange={(e) => set("value", e.target.value)}
              placeholder='ej. un espacio o " - "'
            />
          </Field>
        </>
      )}

      {kind === "limit" && (
        <>
          <Field label="Quedarse con">
            <select
              className={inputCls}
              value={fields.limitMode}
              onChange={(e) => set("limitMode", e.target.value as typeof fields.limitMode)}
            >
              <option value="head">Las primeras filas</option>
              <option value="tail">Las últimas filas</option>
              <option value="sample">Una muestra aleatoria</option>
            </select>
          </Field>
          <Field label="Cuántas filas">
            <input
              className={inputCls}
              value={fields.value}
              onChange={(e) => set("value", e.target.value)}
              placeholder="ej. 10"
              inputMode="numeric"
            />
          </Field>
        </>
      )}

      {kind === "custom" && (
        <>
          <Field label="Tu línea de pandas (el DataFrame se llama df)">
            <textarea
              className={`${inputCls} min-h-24 font-mono text-xs`}
              value={fields.value}
              onChange={(e) => set("value", e.target.value)}
              placeholder={'df = df[df["edad"] > 30]\ndf["total"] = df["a"] + df["b"]'}
              spellCheck={false}
            />
          </Field>
          <p className="-mt-2 text-[11px] leading-snug text-slate-600">
            Modo experto: el código se ejecuta con pandas (pd) y numpy (np) en tu navegador. Si algo
            falla, verás el error y podrás editar el paso.
          </p>
        </>
      )}

      <div className="mt-1 flex gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={disabled || !ready}
          className="flex-1 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
        >
          {initial ? "Guardar cambios" : "Añadir paso"}
        </button>
        {initial && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}
