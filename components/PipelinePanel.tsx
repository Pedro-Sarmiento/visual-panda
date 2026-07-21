"use client";

import { useRef } from "react";
import { opLabel, opToCode, type Step } from "@/lib/operations";

type Props = {
  steps: Step[];
  failedStepId: string | null;
  editingStepId: string | null;
  onRemove: (id: string) => void;
  onClear: () => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onEdit: (id: string) => void;
  onSaveRecipe: () => void;
  onLoadRecipe: (jsonText: string) => void;
};

export default function PipelinePanel({
  steps,
  failedStepId,
  editingStepId,
  onRemove,
  onClear,
  onMove,
  onEdit,
  onSaveRecipe,
  onLoadRecipe,
}: Props) {
  const recipeInputRef = useRef<HTMLInputElement>(null);

  const iconBtn =
    "rounded p-1 text-slate-500 transition-colors hover:bg-slate-700 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500";

  return (
    <div className="flex flex-col gap-2">
      {steps.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
          Aún no hay pasos — añade uno arriba. Cada paso transforma la tabla y verás el resultado al
          instante.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {steps.map((step, i) => {
            const failed = step.id === failedStepId;
            const editing = step.id === editingStepId;
            return (
              <li
                key={step.id}
                className={`group rounded-lg border p-2.5 ${
                  failed
                    ? "border-rose-500/60 bg-rose-500/10"
                    : editing
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800 bg-slate-900/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-200">
                      <span className="mr-1.5 font-mono text-xs text-emerald-400">{i + 1}.</span>
                      {opLabel(step.op)}
                    </p>
                    <code className="mt-1 block truncate font-mono text-[11px] text-slate-500">
                      {opToCode(step.op).split("\n")[0]}
                    </code>
                    {failed && (
                      <p className="mt-1 text-xs text-rose-300">
                        Este paso falló — edítalo o elimínalo.
                      </p>
                    )}
                    {editing && <p className="mt-1 text-xs text-emerald-300">Editando este paso…</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button type="button" onClick={() => onMove(step.id, -1)} disabled={i === 0} title="Subir" className={iconBtn}>
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => onMove(step.id, 1)}
                      disabled={i === steps.length - 1}
                      title="Bajar"
                      className={iconBtn}
                    >
                      ↓
                    </button>
                    <button type="button" onClick={() => onEdit(step.id)} title="Editar paso" className={iconBtn}>
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(step.id)}
                      title="Eliminar paso"
                      className="rounded p-1 text-slate-500 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {steps.length > 0 && (
          <>
            <button
              type="button"
              onClick={onClear}
              className="text-xs text-slate-500 underline-offset-2 hover:text-rose-300 hover:underline"
            >
              Borrar todos
            </button>
            <button
              type="button"
              onClick={onSaveRecipe}
              className="text-xs text-slate-500 underline-offset-2 hover:text-emerald-300 hover:underline"
            >
              💾 Guardar receta
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => recipeInputRef.current?.click()}
          className="text-xs text-slate-500 underline-offset-2 hover:text-emerald-300 hover:underline"
        >
          📂 Cargar receta
        </button>
        <input
          ref={recipeInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) onLoadRecipe(await f.text());
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-[11px] leading-snug text-slate-600">
        Una receta guarda tus pasos como archivo .json para reaplicarlos a otro CSV (por ejemplo, el
        informe del mes que viene).
      </p>
    </div>
  );
}
