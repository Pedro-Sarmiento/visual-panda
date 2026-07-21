"use client";

import { useRef, useState } from "react";
import { confirmLargeFile } from "@/lib/files";
import type { SourceFile } from "@/lib/pyodide";

type Props = {
  onFile: (file: SourceFile) => void;
  onSample: () => void;
  pyStatus: "loading" | "ready" | "error";
};

export async function fileToSource(file: File): Promise<SourceFile> {
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    return { name: file.name, data: new Uint8Array(await file.arrayBuffer()) };
  }
  return { name: file.name, data: await file.text() };
}

export default function DropZone({ onFile, onSample, pyStatus }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!/\.(csv|txt|xlsx|xls)$/i.test(file.name)) {
      setReadError("Ese archivo no parece un CSV ni un Excel. Suelta un .csv, .xlsx o .xls.");
      return;
    }
    if (!confirmLargeFile(file)) return;
    setReadError(null);
    onFile(await fileToSource(file));
  }

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-6 p-8"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Visual Panda</h1>
        <p className="mt-2 max-w-md text-balance text-slate-400">
          Limpia, filtra y transforma tus datos con{" "}
          <span className="font-mono text-emerald-400">pandas</span> de verdad — sin escribir
          código. Todo se ejecuta en tu navegador: tus datos nunca salen de este equipo.
        </p>
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`flex w-full max-w-xl cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-10 py-14 transition-colors ${
          dragging
            ? "border-emerald-400 bg-emerald-400/10"
            : "border-slate-700 bg-slate-900/60 hover:border-emerald-500/60 hover:bg-slate-900"
        }`}
      >
        <svg
          className="size-10 text-emerald-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
          />
        </svg>
        <span className="text-lg font-medium text-white">Suelta aquí tu CSV o Excel</span>
        <span className="text-sm text-slate-400">o haz clic para elegir un archivo</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt,.xlsx,.xls,text/csv"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {readError && <p className="text-sm text-rose-400">{readError}</p>}

      <button
        type="button"
        onClick={onSample}
        className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-white"
      >
        ¿No tienes un archivo a mano? Prueba con datos de ejemplo
      </button>

      <p className="text-xs text-slate-500">
        {pyStatus === "loading" && "Preparando el motor de Python en segundo plano…"}
        {pyStatus === "ready" && "Motor de Python listo"}
        {pyStatus === "error" &&
          "No se pudo cargar el motor de Python — revisa tu conexión y recarga la página."}
      </p>
    </div>
  );
}
