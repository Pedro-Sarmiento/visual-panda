import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import OperationBuilder from "@/components/OperationBuilder";

const columns = ["nombre", "edad", "salario"];
const dtypes = ["object", "int64", "float64"];

function renderBuilder(overrides: Partial<Parameters<typeof OperationBuilder>[0]> = {}) {
  const props = {
    columns,
    dtypes,
    onSubmit: vi.fn(),
    disabled: false,
    auxFiles: [],
    onAddAuxFile: vi.fn(),
    ...overrides,
  };
  render(<OperationBuilder {...props} />);
  return props;
}

describe("OperationBuilder", () => {
  it("construye un filtro y limpia el valor tras añadirlo", () => {
    const props = renderBuilder();
    fireEvent.change(screen.getByPlaceholderText("ej. 30 o Madrid"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir paso" }));
    expect(props.onSubmit).toHaveBeenCalledWith({
      kind: "filter",
      column: "nombre",
      op: "==",
      value: "30",
    });
    expect(screen.getByPlaceholderText("ej. 30 o Madrid")).toHaveValue("");
  });

  it("no permite añadir un filtro sin valor", () => {
    renderBuilder();
    expect(screen.getByRole("button", { name: "Añadir paso" })).toBeDisabled();
  });

  it("el filtro 'está vacío' no necesita valor", () => {
    const props = renderBuilder();
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[2], { target: { value: "isnull" } }); // condición
    fireEvent.click(screen.getByRole("button", { name: "Añadir paso" }));
    expect(props.onSubmit).toHaveBeenCalledWith({
      kind: "filter",
      column: "nombre",
      op: "isnull",
      value: "",
    });
  });

  it("construye un groupby con varias métricas", () => {
    const props = renderBuilder();
    const kindSelect = screen.getAllByRole("combobox")[0];
    fireEvent.change(kindSelect, { target: { value: "groupby" } });
    fireEvent.click(screen.getByLabelText("nombre"));
    fireEvent.click(screen.getByText("+ añadir otra métrica"));
    fireEvent.click(screen.getByRole("button", { name: "Añadir paso" }));
    expect(props.onSubmit).toHaveBeenCalledWith({
      kind: "groupby",
      by: ["nombre"],
      aggs: [
        { target: "edad", func: "sum" },
        { target: "edad", func: "sum" },
      ],
    });
  });

  it("el modo experto exige código no vacío", () => {
    const props = renderBuilder();
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "custom" } });
    const button = screen.getByRole("button", { name: "Añadir paso" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: 'df = df.head(3)' } });
    fireEvent.click(button);
    expect(props.onSubmit).toHaveBeenCalledWith({ kind: "custom", code: "df = df.head(3)" });
  });

  it("en modo edición muestra Guardar cambios y permite cancelar", () => {
    const onCancelEdit = vi.fn();
    renderBuilder({
      initial: { kind: "sort", column: "edad", ascending: false },
      onCancelEdit,
    });
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancelEdit).toHaveBeenCalled();
  });

  it("carga los valores del paso que se edita", () => {
    const props = renderBuilder({
      initial: { kind: "filter", column: "edad", op: ">", value: "30" },
      onCancelEdit: vi.fn(),
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(props.onSubmit).toHaveBeenCalledWith({ kind: "filter", column: "edad", op: ">", value: "30" });
  });

  it("la columna de cruce se elige entre las del segundo archivo", () => {
    renderBuilder({
      auxFiles: [{ name: "ventas.csv", columns: ["id_cliente", "importe"] }],
    });
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "merge" } });
    expect(screen.getByRole("option", { name: "id_cliente" })).toBeInTheDocument();
  });

  it("redondear exige un número de decimales válido", () => {
    const props = renderBuilder();
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "round" } });
    const button = screen.getByRole("button", { name: "Añadir paso" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("ej. 2"), { target: { value: "2" } });
    fireEvent.click(button);
    expect(props.onSubmit).toHaveBeenCalledWith({ kind: "round", column: "edad", decimals: 2 });
  });
});
