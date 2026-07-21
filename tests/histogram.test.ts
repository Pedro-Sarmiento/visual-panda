import { describe, expect, it } from "vitest";
import { buildHistogram } from "@/components/ChartPanel";

describe("buildHistogram", () => {
  it("reparte los valores en los intervalos", () => {
    const bins = buildHistogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
    expect(bins).toHaveLength(5);
    expect(bins.reduce((acc, b) => acc + b.valor, 0)).toBe(11);
  });

  it("el valor máximo cae en el último intervalo", () => {
    const bins = buildHistogram([0, 10], 10);
    expect(bins[9].valor).toBe(1);
  });

  it("una lista vacía devuelve cero intervalos", () => {
    expect(buildHistogram([])).toEqual([]);
  });

  it("valores idénticos producen un único intervalo", () => {
    expect(buildHistogram([5, 5, 5])).toEqual([{ name: "5", valor: 3 }]);
  });
});
