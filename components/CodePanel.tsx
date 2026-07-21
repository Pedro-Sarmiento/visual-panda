"use client";

import { useState } from "react";
import { buildScript, type Step } from "@/lib/operations";

export default function CodePanel({ steps, fileName }: { steps: Step[]; fileName: string }) {
  const [copied, setCopied] = useState(false);
  const script = buildScript(steps, fileName);

  async function copy() {
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div>
      <div className="flex items-center justify-end border-b border-slate-800 px-3 py-1.5">
        <span className="mr-auto text-[11px] text-slate-500">
          Este es el código pandas real que generan tus pasos — cópialo y ejecútalo en Python.
        </span>
        <button
          type="button"
          onClick={copy}
          className="rounded px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? "Copiado ✓" : "Copiar"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-emerald-200/90">
        {script}
      </pre>
    </div>
  );
}
