// Carga Pyodide (CPython compilado a WebAssembly) desde CDN y ejecuta el
// pipeline de pandas íntegramente en el navegador — los datos nunca salen del equipo.

export type TableData = {
  columns: string[];
  rows: unknown[][];
};

export type PipelineResult = {
  columns: string[];
  dtypes: string[];
  nulls: number[];
  rows: unknown[][];
  shape: [number, number];
  csv?: string;
  stats?: TableData;
};

export type SourceFile = {
  name: string;
  /** CSV como texto; Excel como bytes. */
  data: string | Uint8Array;
};

type Pyodide = {
  loadPackage: (name: string) => Promise<void>;
  runPythonAsync: (code: string) => Promise<string>;
  globals: { set: (name: string, value: unknown) => void };
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
    unlink: (path: string) => void;
  };
};

declare global {
  interface Window {
    loadPyodide: (opts: { indexURL: string }) => Promise<Pyodide>;
  }
}

const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

let pyodidePromise: Promise<Pyodide> | null = null;
let openpyxlPromise: Promise<void> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("No se pudo cargar el motor de Python. Revisa tu conexión."));
    document.head.appendChild(s);
  });
}

export function getPyodide(): Promise<Pyodide> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      await loadScript(PYODIDE_BASE + "pyodide.js");
      const py = await window.loadPyodide({ indexURL: PYODIDE_BASE });
      await py.loadPackage("pandas");
      return py;
    })();
    pyodidePromise.catch(() => {
      pyodidePromise = null; // permitir reintento tras un fallo de carga
    });
  }
  return pyodidePromise;
}

function isExcelName(name: string): boolean {
  return /\.(xlsx|xls)$/i.test(name);
}

async function ensureOpenpyxl(py: Pyodide): Promise<void> {
  // openpyxl no está en el repositorio de paquetes de Pyodide: se instala
  // desde PyPI con micropip (es Python puro, funciona en WebAssembly).
  if (!openpyxlPromise) {
    openpyxlPromise = (async () => {
      await py.loadPackage("micropip");
      await py.runPythonAsync('import micropip\nawait micropip.install("openpyxl")');
    })();
    openpyxlPromise.catch(() => {
      openpyxlPromise = null;
    });
  }
  return openpyxlPromise;
}

function writeToFS(py: Pyodide, file: SourceFile): void {
  const bytes = typeof file.data === "string" ? new TextEncoder().encode(file.data) : file.data;
  py.FS.writeFile(file.name, bytes);
}

const PREVIEW_ROWS = 200;

export type RunOptions = {
  wantCsv?: boolean;
  wantXlsx?: boolean;
  wantStats?: boolean;
  auxFiles?: SourceFile[];
};

export type RunOutput = PipelineResult & { xlsx?: Uint8Array };

export async function runPipeline(
  file: SourceFile,
  codeLines: string[],
  options: RunOptions = {},
): Promise<RunOutput> {
  const py = await getPyodide();

  const anyExcel =
    isExcelName(file.name) ||
    options.wantXlsx ||
    (options.auxFiles ?? []).some((f) => isExcelName(f.name));
  if (anyExcel) await ensureOpenpyxl(py);

  writeToFS(py, file);
  for (const aux of options.auxFiles ?? []) writeToFS(py, aux);

  py.globals.set("_want_csv", options.wantCsv ? 1 : 0);
  py.globals.set("_want_stats", options.wantStats ? 1 : 0);
  py.globals.set("_want_xlsx", options.wantXlsx ? 1 : 0);

  const readCall = isExcelName(file.name)
    ? `pd.read_excel(${JSON.stringify(file.name)})`
    : `pd.read_csv(${JSON.stringify(file.name)})`;

  const script = [
    "import pandas as pd",
    "import numpy as np",
    "import io, json",
    `df = ${readCall}`,
    ...codeLines,
    "_head = df.head(" + PREVIEW_ROWS + ")",
    "_payload = {",
    '    "columns": [str(c) for c in df.columns],',
    '    "dtypes": [str(t) for t in df.dtypes],',
    '    "nulls": [int(n) for n in df.isna().sum()],',
    '    "rows": json.loads(_head.to_json(orient="values", date_format="iso", default_handler=str)),',
    '    "shape": [int(df.shape[0]), int(df.shape[1])],',
    "}",
    "if _want_csv:",
    '    _payload["csv"] = df.to_csv(index=False)',
    "if _want_stats:",
    "    try:",
    '        _desc = df.describe(include="all")',
    "    except Exception:",
    "        _desc = df.describe()",
    '    _desc = _desc.round(3).reset_index().rename(columns={"index": "estadística"})',
    '    _payload["stats"] = {',
    '        "columns": [str(c) for c in _desc.columns],',
    '        "rows": json.loads(_desc.to_json(orient="values", date_format="iso", default_handler=str)),',
    "    }",
    "if _want_xlsx:",
    '    df.to_excel("_resultado.xlsx", index=False)',
    "json.dumps(_payload)",
  ].join("\n");

  const raw = await py.runPythonAsync(script);
  const result = JSON.parse(raw) as RunOutput;

  if (options.wantXlsx) {
    result.xlsx = py.FS.readFile("_resultado.xlsx");
    py.FS.unlink("_resultado.xlsx");
  }
  return result;
}

/** Reduce el traceback de Pyodide a la última línea, la del error de pandas/Python. */
export function friendlyPythonError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lines = msg.trim().split("\n").filter(Boolean);
  return lines[lines.length - 1] ?? msg;
}
