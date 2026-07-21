import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PipelinePanel from "@/components/PipelinePanel";
import type { Step } from "@/lib/operations";

const steps: Step[] = [
  { id: "s1", op: { kind: "filter", column: "edad", op: ">", value: "30" } },
  { id: "s2", op: { kind: "sort", column: "edad", ascending: false } },
];

function renderPanel(overrides: Partial<Parameters<typeof PipelinePanel>[0]> = {}) {
  const props = {
    steps,
    failedStepId: null,
    editingStepId: null,
    onRemove: vi.fn(),
    onClear: vi.fn(),
    onMove: vi.fn(),
    onEdit: vi.fn(),
    onSaveRecipe: vi.fn(),
    onLoadRecipe: vi.fn(),
    ...overrides,
  };
  render(<PipelinePanel {...props} />);
  return props;
}

describe("PipelinePanel", () => {
  it("muestra los pasos numerados en lenguaje natural", () => {
    renderPanel();
    expect(screen.getByText("Filtrar: edad es mayor que 30")).toBeInTheDocument();
    expect(screen.getByText("Ordenar por edad (descendente)")).toBeInTheDocument();
  });

  it("muestra un mensaje cuando no hay pasos", () => {
    renderPanel({ steps: [] });
    expect(screen.getByText(/Aún no hay pasos/)).toBeInTheDocument();
  });

  it("no permite subir el primero ni bajar el último", () => {
    renderPanel();
    const upButtons = screen.getAllByTitle("Subir");
    const downButtons = screen.getAllByTitle("Bajar");
    expect(upButtons[0]).toBeDisabled();
    expect(downButtons[downButtons.length - 1]).toBeDisabled();
  });

  it("reordena con las flechas", () => {
    const props = renderPanel();
    fireEvent.click(screen.getAllByTitle("Bajar")[0]);
    expect(props.onMove).toHaveBeenCalledWith("s1", 1);
  });

  it("elimina y edita pasos", () => {
    const props = renderPanel();
    fireEvent.click(screen.getAllByTitle("Eliminar paso")[1]);
    expect(props.onRemove).toHaveBeenCalledWith("s2");
    fireEvent.click(screen.getAllByTitle("Editar paso")[0]);
    expect(props.onEdit).toHaveBeenCalledWith("s1");
  });

  it("marca el paso que falló", () => {
    renderPanel({ failedStepId: "s2" });
    expect(screen.getByText(/Este paso falló/)).toBeInTheDocument();
  });

  it("ofrece guardar la receta cuando hay pasos", () => {
    const props = renderPanel();
    fireEvent.click(screen.getByText("Guardar receta"));
    expect(props.onSaveRecipe).toHaveBeenCalled();
  });
});
