import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import DataTable from "@/components/DataTable";
import type { PipelineResult } from "@/lib/pyodide";

const data: PipelineResult = {
  columns: ["nombre", "edad"],
  dtypes: ["object", "int64"],
  nulls: [0, 2],
  rows: [
    ["Ana García con un texto larguísimo que no cabe", 29],
    [null, 41],
  ],
  shape: [2, 2],
};

describe("DataTable", () => {
  it("pinta cabeceras, tipos y avisos de vacíos", () => {
    render(<DataTable data={data} onQuickOp={() => {}} />);
    expect(screen.getByText("nombre")).toBeInTheDocument();
    expect(screen.getByText("texto")).toBeInTheDocument();
    expect(screen.getByText("entero")).toBeInTheDocument();
    expect(screen.getByText("2 vacíos")).toBeInTheDocument();
  });

  it("muestra — para los valores vacíos", () => {
    render(<DataTable data={data} onQuickOp={() => {}} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("al pinchar una celda se expande in situ y al repetir se pliega", () => {
    render(<DataTable data={data} onQuickOp={() => {}} />);
    const cell = screen.getByText(/texto larguísimo/).closest("td")!;
    expect(cell).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-expanded", "true");
    expect(cell.className).toContain("whitespace-pre-wrap");
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-expanded", "false");
  });

  it("la celda expandida se pliega con Escape", () => {
    render(<DataTable data={data} onQuickOp={() => {}} />);
    const cell = screen.getByText(/texto larguísimo/).closest("td")!;
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(cell).toHaveAttribute("aria-expanded", "false");
  });

  it("el menú de cabecera lanza acciones rápidas", () => {
    const onQuickOp = vi.fn();
    render(<DataTable data={data} onQuickOp={onQuickOp} />);
    fireEvent.click(screen.getByRole("button", { name: /edad/ }));
    fireEvent.click(screen.getByText("↑ Ordenar ascendente"));
    expect(onQuickOp).toHaveBeenCalledWith({ kind: "sort", column: "edad", ascending: true });
  });

  it("el menú permite eliminar la columna", () => {
    const onQuickOp = vi.fn();
    render(<DataTable data={data} onQuickOp={onQuickOp} />);
    fireEvent.click(screen.getByRole("button", { name: /nombre/ }));
    fireEvent.click(screen.getByText("Eliminar columna"));
    expect(onQuickOp).toHaveBeenCalledWith({ kind: "drop", columns: ["nombre"] });
  });

  it("informa de cuántas filas se muestran", () => {
    render(<DataTable data={data} onQuickOp={() => {}} />);
    expect(screen.getByText(/Mostrando 2 de 2 filas/)).toBeInTheDocument();
  });

  it("muestra un mensaje cuando no quedan filas", () => {
    render(
      <DataTable
        data={{ ...data, rows: [], shape: [0, 2] }}
        onQuickOp={() => {}}
      />,
    );
    expect(screen.getByText(/Ninguna fila coincide/)).toBeInTheDocument();
  });
});
