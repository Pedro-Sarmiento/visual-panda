"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ChartPanel from "@/components/ChartPanel";
import CodePanel from "@/components/CodePanel";
import DataTable from "@/components/DataTable";
import DropZone, { fileToSource } from "@/components/DropZone";
import Modal from "@/components/Modal";
import OperationBuilder, { type AuxFileInfo } from "@/components/OperationBuilder";
import PipelinePanel from "@/components/PipelinePanel";
import StatsTable from "@/components/StatsTable";
import { csvHeaders } from "@/lib/csv";
import { useLenis } from "@/lib/useLenis";
import {
  opToCode,
  parseRecipe,
  recipeHasCustomCode,
  recipeToJson,
  type Operation,
  type Step,
} from "@/lib/operations";
import {
  friendlyPythonError,
  getPyodide,
  runPipeline,
  type PipelineResult,
  type SourceFile,
  type TableData,
} from "@/lib/pyodide";
import { SAMPLE_CSV, SAMPLE_NAME } from "@/lib/sample";

type AuxFile = SourceFile & { columns?: string[] };

function downloadBlob(content: BlobPart, name: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [pyStatus, setPyStatus] = useState<"loading" | "ready" | "error">("loading");
  const [file, setFile] = useState<SourceFile | null>(null);
  const [auxFiles, setAuxFiles] = useState<AuxFile[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [preview, setPreview] = useState<PipelineResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedStepId, setFailedStepId] = useState<string | null>(null);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<"code" | "chart">("code");
  const [stats, setStats] = useState<TableData | null>(null);
  const [downloadAsk, setDownloadAsk] = useState<"csv" | "xlsx" | null>(null);
  const [downloadName, setDownloadName] = useState("");
  const runId = useRef(0);
  // Mantiene la vista de trabajo montada mientras se desliza de vuelta al inicio.
  const [lingering, setLingering] = useState<SourceFile | null>(null);
  const lingerTimer = useRef<number | null>(null);
  // Scroll suave (Lenis) en el panel lateral de pasos.
  const asideRef = useRef<HTMLElement>(null);
  useLenis(asideRef, Boolean(file ?? lingering));

  // Precalienta el motor de Python para que esté listo cuando llegue el archivo.
  useEffect(() => {
    getPyodide()
      .then(() => setPyStatus("ready"))
      .catch(() => setPyStatus("error"));
  }, []);

  const execute = useCallback(
    async (src: SourceFile, nextSteps: Step[], aux: AuxFile[]) => {
      const id = ++runId.current;
      setBusy(true);
      try {
        const result = await runPipeline(src, nextSteps.map((s) => opToCode(s.op)), {
          auxFiles: aux,
        });
        if (id !== runId.current) return true;
        setPreview(result);
        setError(null);
        setFailedStepId(null);
        return true;
      } catch (err) {
        if (id !== runId.current) return false;
        setError(friendlyPythonError(err));
        return false;
      } finally {
        if (id === runId.current) setBusy(false);
      }
    },
    [],
  );

  const loadFile = useCallback(
    async (src: SourceFile) => {
      if (lingerTimer.current) {
        window.clearTimeout(lingerTimer.current);
        lingerTimer.current = null;
      }
      setLingering(null);
      setFile(src);
      setSteps([]);
      setPreview(null);
      setError(null);
      setFailedStepId(null);
      setEditingStepId(null);
      const ok = await execute(src, [], auxFiles);
      if (!ok) setFile(null); // archivo ilegible: volvemos a la pantalla inicial con el error
    },
    [execute, auxFiles],
  );

  async function applySteps(next: Step[], markFailed?: string) {
    if (!file) return;
    setSteps(next);
    const ok = await execute(file, next, auxFiles);
    if (!ok && markFailed) setFailedStepId(markFailed);
  }

  async function submitOp(op: Operation) {
    if (editingStepId) {
      const next = steps.map((s) => (s.id === editingStepId ? { ...s, op } : s));
      setEditingStepId(null);
      await applySteps(next, editingStepId);
    } else {
      const step: Step = { id: crypto.randomUUID(), op };
      await applySteps([...steps, step], step.id);
    }
  }

  async function addAuxFile(f: File) {
    const src = await fileToSource(f);
    const aux: AuxFile = {
      ...src,
      columns: typeof src.data === "string" ? csvHeaders(src.data) : undefined,
    };
    setAuxFiles((prev) => [...prev.filter((a) => a.name !== aux.name), aux]);
  }

  function moveStep(id: string, dir: -1 | 1) {
    const i = steps.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    void applySteps(next);
  }

  function saveRecipe() {
    downloadBlob(recipeToJson(steps), "receta-visual-panda.json", "application/json");
  }

  function loadRecipe(jsonText: string) {
    try {
      const ops = parseRecipe(jsonText);
      if (
        recipeHasCustomCode(ops) &&
        !window.confirm(
          "Esta receta incluye pasos de código pandas escrito a mano que se ejecutarán en tu navegador. " +
            "Cárgala solo si confías en quien te la ha enviado. ¿Continuar?",
        )
      ) {
        return;
      }
      const next = ops.map((op) => ({ id: crypto.randomUUID(), op }));
      void applySteps(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function askDownload(format: "csv" | "xlsx") {
    if (!file) return;
    const base = file.name.replace(/\.(csv|txt|xlsx|xls)$/i, "");
    setDownloadName(`${base}_limpio`);
    setDownloadAsk(format);
  }

  async function download(format: "csv" | "xlsx", name: string) {
    if (!file) return;
    setDownloadAsk(null);
    setBusy(true);
    try {
      const result = await runPipeline(file, steps.map((s) => opToCode(s.op)), {
        auxFiles,
        wantCsv: format === "csv",
        wantXlsx: format === "xlsx",
      });
      const safeName = (name.trim() || "resultado").replace(/\.(csv|xlsx)$/i, "");
      if (format === "csv") {
        downloadBlob(result.csv ?? "", `${safeName}.csv`, "text/csv;charset=utf-8");
      } else if (result.xlsx) {
        downloadBlob(
          result.xlsx.slice().buffer,
          `${safeName}.xlsx`,
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
      }
    } catch (err) {
      setError(friendlyPythonError(err));
    } finally {
      setBusy(false);
    }
  }

  async function showStats() {
    if (!file) return;
    setBusy(true);
    try {
      const result = await runPipeline(file, steps.map((s) => opToCode(s.op)), {
        auxFiles,
        wantStats: true,
      });
      if (result.stats) setStats(result.stats);
    } catch (err) {
      setError(friendlyPythonError(err));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    runId.current++;
    setLingering(file);
    setFile(null);
    setBusy(false);
    setStats(null);
    setDownloadAsk(null);
    // El estado de la mesa de trabajo se limpia cuando termina el deslizamiento.
    lingerTimer.current = window.setTimeout(() => {
      lingerTimer.current = null;
      setLingering(null);
      setSteps([]);
      setPreview(null);
      setError(null);
      setFailedStepId(null);
      setEditingStepId(null);
    }, 550);
  }

  const editingStep = steps.find((s) => s.id === editingStepId);

  const headerBtn =
    "rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-500 hover:text-white disabled:opacity-40";

  const activeFile = file ?? lingering;

  return (
    <main className="h-dvh overflow-hidden">
      <div
        className={`flex h-full w-[200%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          file ? "-translate-x-1/2" : ""
        }`}
      >
        {/* Pantalla de inicio (carril izquierdo) */}
        <div className="flex h-full w-1/2 flex-col overflow-y-auto">
          <DropZone
            onFile={loadFile}
            onSample={() => loadFile({ name: SAMPLE_NAME, data: SAMPLE_CSV })}
            pyStatus={pyStatus}
          />
          {error && !activeFile && (
            <p className="pb-8 text-center text-sm text-rose-400">
              No se pudo leer el archivo: {error}
            </p>
          )}
        </div>

        {/* Mesa de trabajo (carril derecho, entra empujando desde la derecha) */}
        <div className="flex h-full w-1/2 flex-col">
          {activeFile && (
            <>
      <header className="flex items-center gap-3 border-b border-slate-800 bg-slate-950/80 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-semibold text-white">Visual Panda</h1>
          <p className="truncate text-xs text-slate-400">
            {activeFile.name}
            {preview && (
              <>
                {" · "}
                {preview.shape[0].toLocaleString("es-ES")} filas × {preview.shape[1]} columnas
              </>
            )}
          </p>
        </div>
        {busy && (
          <span className="flex items-center gap-2 text-xs text-emerald-300">
            <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
            ejecutando pandas…
          </span>
        )}
        <button type="button" onClick={showStats} disabled={busy} className={headerBtn}>
          Estadísticas
        </button>
        <button type="button" onClick={reset} className={headerBtn}>
          Nuevo archivo
        </button>
        <button type="button" onClick={() => askDownload("xlsx")} disabled={busy} className={headerBtn}>
          Excel
        </button>
        <button
          type="button"
          onClick={() => askDownload("csv")}
          disabled={busy}
          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400"
        >
          Descargar CSV
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          ref={asideRef}
          className="w-80 shrink-0 overflow-y-auto border-r border-slate-800 bg-slate-950/50"
        >
          <div className="flex flex-col gap-5 p-4">
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {editingStep ? "Editar paso" : "Añadir un paso"}
            </h2>
            {preview ? (
              <OperationBuilder
                key={editingStepId ?? "new"}
                columns={preview.columns}
                dtypes={preview.dtypes}
                onSubmit={submitOp}
                disabled={busy}
                auxFiles={auxFiles as AuxFileInfo[]}
                onAddAuxFile={addAuxFile}
                initial={editingStep?.op}
                onCancelEdit={() => setEditingStepId(null)}
              />
            ) : (
              <p className="text-xs text-slate-500">Cargando…</p>
            )}
          </section>
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tus pasos ({steps.length})
            </h2>
            <PipelinePanel
              steps={steps}
              failedStepId={failedStepId}
              editingStepId={editingStepId}
              onRemove={(id) => {
                if (id === editingStepId) setEditingStepId(null);
                void applySteps(steps.filter((s) => s.id !== id));
              }}
              onClear={() => {
                setEditingStepId(null);
                void applySteps([]);
              }}
              onMove={moveStep}
              onEdit={setEditingStepId}
              onSaveRecipe={saveRecipe}
              onLoadRecipe={loadRecipe}
            />
          </section>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col gap-3 p-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              <p>
                pandas no pudo ejecutar ese paso:{" "}
                <span className="font-mono text-xs">{error}</span> — la tabla muestra el último
                resultado correcto.
              </p>
            </div>
          )}
          {preview ? (
            <DataTable data={preview} onQuickOp={submitOp} />
          ) : (
            <div className="flex flex-1 items-center justify-center text-slate-500">
              Leyendo tu archivo con pandas…
            </div>
          )}

          <div className="rounded-xl border border-slate-800 bg-slate-950">
            <div className="flex gap-1 border-b border-slate-800 px-2 pt-1.5">
              {(
                [
                  { id: "code", label: "Código pandas" },
                  { id: "chart", label: "Gráfico" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBottomTab(tab.id)}
                  className={`rounded-t-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    bottomTab === tab.id
                      ? "bg-slate-800 text-white"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {bottomTab === "code" ? (
              <CodePanel steps={steps} fileName={activeFile.name} />
            ) : preview ? (
              <ChartPanel data={preview} />
            ) : null}
          </div>
        </section>
      </div>
            </>
          )}
        </div>
      </div>

      {stats && (
        <Modal title="Estadísticas del resultado actual (describe)" onClose={() => setStats(null)} wide>
          <StatsTable data={stats} />
        </Modal>
      )}

      {downloadAsk && (
        <Modal
          title={`Descargar como ${downloadAsk === "csv" ? "CSV" : "Excel"}`}
          onClose={() => setDownloadAsk(null)}
        >
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void download(downloadAsk, downloadName);
            }}
          >
            <label className="text-xs font-medium text-slate-400" htmlFor="download-name">
              Nombre del archivo
            </label>
            <div className="flex items-center gap-2">
              <input
                id="download-name"
                autoFocus
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                value={downloadName}
                onChange={(e) => setDownloadName(e.target.value)}
              />
              <span className="text-sm text-slate-500">.{downloadAsk}</span>
            </div>
            <button
              type="submit"
              className="self-end rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              Descargar
            </button>
          </form>
        </Modal>
      )}
    </main>
  );
}
