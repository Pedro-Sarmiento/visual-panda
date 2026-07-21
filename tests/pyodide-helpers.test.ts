import { describe, expect, it } from "vitest";
import { friendlyPythonError } from "@/lib/pyodide";

describe("friendlyPythonError", () => {
  it("se queda con la última línea del traceback", () => {
    const traceback = [
      "Traceback (most recent call last):",
      '  File "<exec>", line 4, in <module>',
      '  File "/lib/python3.12/site-packages/pandas/core/frame.py", line 4090, in __getitem__',
      "    raise KeyError(key)",
      "KeyError: 'columna_inexistente'",
    ].join("\n");
    expect(friendlyPythonError(new Error(traceback))).toBe("KeyError: 'columna_inexistente'");
  });

  it("tolera errores que no son Error", () => {
    expect(friendlyPythonError("algo falló")).toBe("algo falló");
  });

  it("tolera mensajes de una sola línea", () => {
    expect(friendlyPythonError(new Error("ValueError: nada"))).toBe("ValueError: nada");
  });
});
