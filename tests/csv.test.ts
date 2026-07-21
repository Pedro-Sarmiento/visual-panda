import { describe, expect, it } from "vitest";
import { csvHeaders } from "@/lib/csv";

describe("csvHeaders", () => {
  it("extrae las cabeceras de la primera línea", () => {
    expect(csvHeaders("a,b,c\n1,2,3\n")).toEqual(["a", "b", "c"]);
  });

  it("soporta finales de línea de Windows (\\r\\n)", () => {
    expect(csvHeaders("nombre,edad\r\nAna,30\r\n")).toEqual(["nombre", "edad"]);
  });

  it("quita comillas alrededor de las cabeceras", () => {
    expect(csvHeaders('"nombre","edad"\nAna,30')).toEqual(["nombre", "edad"]);
  });

  it("ignora cabeceras vacías y espacios", () => {
    expect(csvHeaders(" a , b ,\n1,2,3")).toEqual(["a", "b"]);
  });

  it("devuelve lista vacía para texto vacío", () => {
    expect(csvHeaders("")).toEqual([]);
  });
});
