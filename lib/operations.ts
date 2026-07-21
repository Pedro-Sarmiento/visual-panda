export type FilterOperator =
  | "=="
  | "!="
  | ">"
  | "<"
  | ">="
  | "<="
  | "contains"
  | "startswith"
  | "endswith"
  | "isnull"
  | "notnull";

export type AggFunc = "sum" | "mean" | "count" | "min" | "max";
export type Arith = "+" | "-" | "*" | "/";
export type DatePart = "year" | "month" | "day" | "weekday";

export type Operation =
  | { kind: "filter"; column: string; op: FilterOperator; value: string }
  | { kind: "sort"; column: string; ascending: boolean }
  | { kind: "select"; columns: string[] }
  | { kind: "drop"; columns: string[] }
  | { kind: "rename"; column: string; to: string }
  | { kind: "dropDuplicates" }
  | { kind: "dropna"; column: string | null }
  | {
      kind: "fillna";
      column: string;
      strategy: "value" | "mean" | "median" | "zero";
      value: string;
    }
  | { kind: "groupby"; by: string[]; aggs: { target: string; func: AggFunc }[] }
  | { kind: "pivot"; index: string; columns: string; values: string; agg: AggFunc }
  | { kind: "valueCounts"; column: string }
  | { kind: "merge"; file: string; leftOn: string; rightOn: string; how: "left" | "inner" }
  | {
      kind: "compute";
      name: string;
      left: string;
      operator: Arith;
      right: string;
      rightIsColumn: boolean;
    }
  | {
      kind: "conditional";
      name: string;
      column: string;
      op: FilterOperator;
      value: string;
      ifTrue: string;
      ifFalse: string;
    }
  | { kind: "datepart"; column: string; part: DatePart; name: string }
  | { kind: "convert"; column: string; to: ConvertTarget }
  | { kind: "text"; column: string; transform: "upper" | "lower" | "title" | "strip" }
  | { kind: "round"; column: string; decimals: number }
  | { kind: "replace"; column: string; find: string; replaceWith: string; mode: "exact" | "substring" }
  | { kind: "limit"; mode: "head" | "tail" | "sample"; n: number }
  | { kind: "running"; column: string; what: RunningWhat; name: string }
  | { kind: "concat"; name: string; left: string; right: string; sep: string }
  | { kind: "custom"; code: string };

export type ConvertTarget = "number" | "integer" | "text" | "datetime" | "boolean" | "category";
export type RunningWhat = "cumsum" | "diff" | "pct_change";

export const TRUTHY_WORDS = ["true", "1", "si", "sí", "yes", "verdadero"];

export type Step = { id: string; op: Operation };

export const AGG_LABELS: Record<AggFunc, string> = {
  sum: "suma",
  mean: "media",
  count: "recuento",
  min: "mínimo",
  max: "máximo",
};

export const PART_LABELS: Record<DatePart, string> = {
  year: "año",
  month: "mes",
  day: "día",
  weekday: "día de la semana",
};

/** Literal de Python para un valor escrito por el usuario: los números siguen siendo números. */
function pyLit(raw: string): string {
  const t = raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return t;
  return JSON.stringify(raw);
}

function col(name: string): string {
  return `df[${JSON.stringify(name)}]`;
}

function isExcelName(name: string): boolean {
  return /\.(xlsx|xls)$/i.test(name);
}

export function readCall(fileName: string): string {
  return isExcelName(fileName)
    ? `pd.read_excel(${JSON.stringify(fileName)})`
    : `pd.read_csv(${JSON.stringify(fileName)})`;
}

/** Condición booleana reutilizada por "filter" y "conditional". */
function condition(column: string, op: FilterOperator, value: string): string {
  if (op === "isnull") return `${col(column)}.isna()`;
  if (op === "notnull") return `${col(column)}.notna()`;
  if (op === "contains")
    return `${col(column)}.astype(str).str.contains(${pyLit(value)}, case=False, na=False)`;
  if (op === "startswith")
    return `${col(column)}.astype(str).str.startswith(${JSON.stringify(value)}, na=False)`;
  if (op === "endswith")
    return `${col(column)}.astype(str).str.endswith(${JSON.stringify(value)}, na=False)`;
  return `${col(column)} ${op} ${pyLit(value)}`;
}

export function opToCode(op: Operation): string {
  switch (op.kind) {
    case "filter":
      return `df = df[${condition(op.column, op.op, op.value)}]`;
    case "sort":
      return `df = df.sort_values(${JSON.stringify(op.column)}, ascending=${op.ascending ? "True" : "False"})`;
    case "select":
      return `df = df[[${op.columns.map((c) => JSON.stringify(c)).join(", ")}]]`;
    case "drop":
      return `df = df.drop(columns=[${op.columns.map((c) => JSON.stringify(c)).join(", ")}])`;
    case "rename":
      return `df = df.rename(columns={${JSON.stringify(op.column)}: ${JSON.stringify(op.to)}})`;
    case "dropDuplicates":
      return `df = df.drop_duplicates()`;
    case "dropna":
      return op.column
        ? `df = df.dropna(subset=[${JSON.stringify(op.column)}])`
        : `df = df.dropna()`;
    case "fillna": {
      const c = col(op.column);
      if (op.strategy === "mean") return `df[${JSON.stringify(op.column)}] = ${c}.fillna(${c}.mean())`;
      if (op.strategy === "median") return `df[${JSON.stringify(op.column)}] = ${c}.fillna(${c}.median())`;
      if (op.strategy === "zero") return `df[${JSON.stringify(op.column)}] = ${c}.fillna(0)`;
      return `df[${JSON.stringify(op.column)}] = ${c}.fillna(${pyLit(op.value)})`;
    }
    case "groupby": {
      const by = `[${op.by.map((c) => JSON.stringify(c)).join(", ")}]`;
      const used = new Map<string, number>();
      const aggs = op.aggs
        .map((a) => {
          let name = aggName(a.target, a.func);
          const times = used.get(name) ?? 0;
          used.set(name, times + 1);
          if (times > 0) name = `${name}_${times + 1}`;
          return `${JSON.stringify(name)}: (${JSON.stringify(a.target)}, ${JSON.stringify(a.func)})`;
        })
        .join(", ");
      return `df = df.groupby(${by}, as_index=False).agg(**{${aggs}})`;
    }
    case "pivot":
      return [
        `df = pd.pivot_table(df, index=${JSON.stringify(op.index)}, columns=${JSON.stringify(op.columns)}, values=${JSON.stringify(op.values)}, aggfunc=${JSON.stringify(op.agg)}).reset_index()`,
        `df.columns = [str(c) for c in df.columns]`,
      ].join("\n");
    case "valueCounts":
      return `df = df[${JSON.stringify(op.column)}].value_counts(dropna=False).reset_index()`;
    case "merge":
      return [
        `df_aux = ${readCall(op.file)}`,
        `df = df.merge(df_aux, left_on=${JSON.stringify(op.leftOn)}, right_on=${JSON.stringify(op.rightOn)}, how=${JSON.stringify(op.how)})`,
      ].join("\n");
    case "compute": {
      const right = op.rightIsColumn ? col(op.right) : pyLit(op.right);
      return `df[${JSON.stringify(op.name)}] = ${col(op.left)} ${op.operator} ${right}`;
    }
    case "conditional":
      return `df[${JSON.stringify(op.name)}] = np.where(${condition(op.column, op.op, op.value)}, ${pyLit(op.ifTrue)}, ${pyLit(op.ifFalse)})`;
    case "datepart": {
      const dt = `pd.to_datetime(${col(op.column)}, errors="coerce").dt`;
      const accessor = op.part === "weekday" ? `${dt}.day_name()` : `${dt}.${op.part}`;
      return `df[${JSON.stringify(op.name)}] = ${accessor}`;
    }
    case "convert": {
      const key = JSON.stringify(op.column);
      if (op.to === "number") return `df[${key}] = pd.to_numeric(df[${key}], errors="coerce")`;
      if (op.to === "integer")
        return `df[${key}] = pd.to_numeric(df[${key}], errors="coerce").astype("Int64")`;
      if (op.to === "datetime") return `df[${key}] = pd.to_datetime(df[${key}], errors="coerce")`;
      if (op.to === "boolean")
        return `df[${key}] = df[${key}].astype(str).str.strip().str.lower().isin(${JSON.stringify(TRUTHY_WORDS).replace(/","/g, '", "')})`;
      if (op.to === "category") return `df[${key}] = df[${key}].astype("category")`;
      return `df[${key}] = df[${key}].astype(str)`;
    }
    case "text":
      return `df[${JSON.stringify(op.column)}] = ${col(op.column)}.astype(str).str.${op.transform}()`;
    case "round":
      return `df[${JSON.stringify(op.column)}] = ${col(op.column)}.round(${op.decimals})`;
    case "replace": {
      const key = JSON.stringify(op.column);
      if (op.mode === "substring")
        return `df[${key}] = df[${key}].astype(str).str.replace(${JSON.stringify(op.find)}, ${JSON.stringify(op.replaceWith)}, regex=False)`;
      return `df[${key}] = df[${key}].replace({${pyLit(op.find)}: ${pyLit(op.replaceWith)}})`;
    }
    case "limit": {
      if (op.mode === "sample") return `df = df.sample(n=min(${op.n}, len(df)), random_state=42)`;
      return `df = df.${op.mode}(${op.n})`;
    }
    case "running": {
      const method = op.what === "cumsum" ? "cumsum()" : op.what === "diff" ? "diff()" : "pct_change()";
      return `df[${JSON.stringify(op.name)}] = ${col(op.column)}.${method}`;
    }
    case "concat":
      return `df[${JSON.stringify(op.name)}] = ${col(op.left)}.astype(str) + ${JSON.stringify(op.sep)} + ${col(op.right)}.astype(str)`;
    case "custom":
      return op.code;
  }
}

export function aggName(target: string, func: AggFunc): string {
  return `${target}_${AGG_LABELS[func]}`;
}

const FILTER_VERBS: Record<string, string> = {
  "==": "es igual a",
  "!=": "es distinto de",
  ">": "es mayor que",
  "<": "es menor que",
  ">=": "es mayor o igual que",
  "<=": "es menor o igual que",
  contains: "contiene",
  startswith: "empieza por",
  endswith: "termina en",
};

export function opLabel(op: Operation): string {
  switch (op.kind) {
    case "filter": {
      if (op.op === "isnull") return `Filtrar: ${op.column} está vacío`;
      if (op.op === "notnull") return `Filtrar: ${op.column} no está vacío`;
      return `Filtrar: ${op.column} ${FILTER_VERBS[op.op]} ${op.value}`;
    }
    case "sort":
      return `Ordenar por ${op.column} (${op.ascending ? "ascendente" : "descendente"})`;
    case "select":
      return `Conservar columnas: ${op.columns.join(", ")}`;
    case "drop":
      return `Eliminar columnas: ${op.columns.join(", ")}`;
    case "rename":
      return `Renombrar ${op.column} → ${op.to}`;
    case "dropDuplicates":
      return "Quitar filas duplicadas";
    case "dropna":
      return op.column
        ? `Quitar filas donde ${op.column} está vacío`
        : "Quitar filas con algún valor vacío";
    case "fillna": {
      const how =
        op.strategy === "value"
          ? `"${op.value}"`
          : op.strategy === "zero"
            ? "0"
            : op.strategy === "mean"
              ? "la media de la columna"
              : "la mediana de la columna";
      return `Rellenar vacíos de ${op.column} con ${how}`;
    }
    case "groupby":
      return `Agrupar por ${op.by.join(" + ")}: ${op.aggs
        .map((a) => `${AGG_LABELS[a.func]} de ${a.target}`)
        .join(", ")}`;
    case "pivot":
      return `Tabla dinámica: ${op.index} × ${op.columns}, ${AGG_LABELS[op.agg]} de ${op.values}`;
    case "valueCounts":
      return `Contar valores de ${op.column}`;
    case "merge":
      return `Cruzar con ${op.file} (${op.leftOn} = ${op.rightOn}, ${op.how === "left" ? "conservar todas mis filas" : "solo coincidencias"})`;
    case "compute":
      return `Nueva columna ${op.name} = ${op.left} ${op.operator} ${op.right}`;
    case "conditional": {
      const cond =
        op.op === "isnull"
          ? `${op.column} está vacío`
          : op.op === "notnull"
            ? `${op.column} no está vacío`
            : `${op.column} ${FILTER_VERBS[op.op]} ${op.value}`;
      return `Columna ${op.name}: si ${cond} → "${op.ifTrue}", si no → "${op.ifFalse}"`;
    }
    case "datepart":
      return `Extraer ${PART_LABELS[op.part]} de ${op.column} → ${op.name}`;
    case "convert": {
      const names: Record<ConvertTarget, string> = {
        number: "número",
        integer: "número entero",
        text: "texto",
        datetime: "fecha",
        boolean: "verdadero/falso",
        category: "categoría",
      };
      return `Convertir ${op.column} a ${names[op.to]}`;
    }
    case "round":
      return `Redondear ${op.column} a ${op.decimals} decimales`;
    case "replace":
      return op.mode === "exact"
        ? `Sustituir en ${op.column}: "${op.find}" → "${op.replaceWith}"`
        : `Sustituir texto en ${op.column}: "${op.find}" → "${op.replaceWith}"`;
    case "limit": {
      const what =
        op.mode === "head"
          ? `las primeras ${op.n} filas`
          : op.mode === "tail"
            ? `las últimas ${op.n} filas`
            : `una muestra aleatoria de ${op.n} filas`;
      return `Quedarse con ${what}`;
    }
    case "running": {
      const what =
        op.what === "cumsum"
          ? "suma acumulada"
          : op.what === "diff"
            ? "diferencia con la fila anterior"
            : "% de cambio";
      return `Nueva columna ${op.name}: ${what} de ${op.column}`;
    }
    case "concat":
      return `Unir ${op.left} + ${op.right} → ${op.name}`;
    case "custom":
      return `Código propio: ${op.code.length > 60 ? op.code.slice(0, 60) + "…" : op.code}`;
    case "text": {
      const t =
        op.transform === "upper"
          ? "MAYÚSCULAS"
          : op.transform === "lower"
            ? "minúsculas"
            : op.transform === "title"
              ? "Tipo Título"
              : "quitar espacios";
      return `Texto: ${t} en ${op.column}`;
    }
  }
}

export function buildScript(steps: Step[], fileName: string): string {
  const needsNumpy = steps.some(
    (s) => s.op.kind === "conditional" || (s.op.kind === "custom" && s.op.code.includes("np.")),
  );
  const lines = [
    "import pandas as pd",
    ...(needsNumpy ? ["import numpy as np"] : []),
    "",
    `df = ${readCall(fileName)}`,
    ...steps.map((s) => opToCode(s.op)),
    "",
    'df.to_csv("resultado.csv", index=False)',
  ];
  return lines.join("\n");
}

// ---- Recetas (exportar/importar la lista de pasos) ----

export type Recipe = { app: "visual-panda"; version: 1; steps: Operation[] };

export function recipeToJson(steps: Step[]): string {
  const recipe: Recipe = { app: "visual-panda", version: 1, steps: steps.map((s) => s.op) };
  return JSON.stringify(recipe, null, 2);
}

const KNOWN_KINDS = new Set<Operation["kind"]>([
  "filter",
  "sort",
  "select",
  "drop",
  "rename",
  "dropDuplicates",
  "dropna",
  "fillna",
  "groupby",
  "pivot",
  "valueCounts",
  "merge",
  "compute",
  "conditional",
  "datepart",
  "convert",
  "text",
  "round",
  "replace",
  "limit",
  "running",
  "concat",
  "custom",
]);

export function parseRecipe(json: string): Operation[] {
  const data = JSON.parse(json) as Partial<Recipe>;
  if (data.app !== "visual-panda" || !Array.isArray(data.steps)) {
    throw new Error("Este archivo no parece una receta de Visual Panda.");
  }
  for (const op of data.steps) {
    if (!op || typeof op !== "object" || !KNOWN_KINDS.has((op as Operation).kind)) {
      throw new Error("La receta contiene un paso desconocido y no se puede aplicar.");
    }
  }
  return data.steps;
}

/** Las recetas con código experto pueden ejecutar Python arbitrario: hay que avisar si vienen de fuera. */
export function recipeHasCustomCode(ops: Operation[]): boolean {
  return ops.some((op) => op.kind === "custom");
}
