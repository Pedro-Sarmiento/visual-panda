import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import DropZone, { fileToSource } from "@/components/DropZone";

function makeFile(name: string, content = "a,b\n1,2\n"): File {
  return new File([content], name, { type: "text/csv" });
}

describe("DropZone", () => {
  it("rechaza archivos que no son CSV ni Excel", async () => {
    const onFile = vi.fn();
    const { container } = render(
      <DropZone onFile={onFile} onSample={() => {}} pyStatus="ready" />,
    );
    const input = container.querySelector('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeFile("documento.pdf")] } });
    await screen.findByText(/no parece un CSV ni un Excel/);
    expect(onFile).not.toHaveBeenCalled();
  });

  it("acepta un CSV y entrega su contenido como texto", async () => {
    const onFile = vi.fn();
    const { container } = render(
      <DropZone onFile={onFile} onSample={() => {}} pyStatus="ready" />,
    );
    const input = container.querySelector('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [makeFile("datos.csv")] } });
    await waitFor(() =>
      expect(onFile).toHaveBeenCalledWith({ name: "datos.csv", data: "a,b\n1,2\n" }),
    );
  });

  it("ofrece los datos de ejemplo", () => {
    const onSample = vi.fn();
    render(<DropZone onFile={() => {}} onSample={onSample} pyStatus="ready" />);
    fireEvent.click(screen.getByText(/datos de ejemplo/));
    expect(onSample).toHaveBeenCalled();
  });

  it("informa del estado del motor de Python", () => {
    render(<DropZone onFile={() => {}} onSample={() => {}} pyStatus="loading" />);
    expect(screen.getByText(/Preparando el motor de Python/)).toBeInTheDocument();
  });
});

describe("fileToSource", () => {
  it("lee los Excel como bytes", async () => {
    const src = await fileToSource(new File([new Uint8Array([1, 2, 3])], "datos.xlsx"));
    expect(src.data).toBeInstanceOf(Uint8Array);
  });

  it("lee los CSV como texto", async () => {
    const src = await fileToSource(makeFile("datos.csv"));
    expect(typeof src.data).toBe("string");
  });
});
