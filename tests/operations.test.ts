import { describe, expect, it } from "vitest";
import {
  aggName,
  buildScript,
  opLabel,
  opToCode,
  parseRecipe,
  recipeToJson,
  type Operation,
  type Step,
} from "@/lib/operations";

describe("opToCode — filtros", () => {
  it("compara números sin comillas", () => {
    expect(opToCode({ kind: "filter", column: "edad", op: ">", value: "30" })).toBe(
      'df = df[df["edad"] > 30]',
    );
  });

  it("compara decimales y negativos sin comillas", () => {
    expect(opToCode({ kind: "filter", column: "x", op: "<=", value: "-1.5" })).toBe(
      'df = df[df["x"] <= -1.5]',
    );
  });

  it("compara texto con comillas", () => {
    expect(opToCode({ kind: "filter", column: "ciudad", op: "==", value: "Madrid" })).toBe(
      'df = df[df["ciudad"] == "Madrid"]',
    );
  });

  it("escapa comillas dentro del valor", () => {
    expect(opToCode({ kind: "filter", column: "c", op: "==", value: 'a"b' })).toBe(
      'df = df[df["c"] == "a\\"b"]',
    );
  });

  it("escapa comillas en el nombre de columna", () => {
    expect(opToCode({ kind: "filter", column: 'co"l', op: "isnull", value: "" })).toBe(
      'df = df[df["co\\"l"].isna()]',
    );
  });

  it("contains usa str.contains sin distinguir mayúsculas", () => {
    expect(opToCode({ kind: "filter", column: "c", op: "contains", value: "ing" })).toBe(
      'df = df[df["c"].astype(str).str.contains("ing", case=False, na=False)]',
    );
  });

  it("contains con valor numérico lo trata como texto", () => {
    // str.contains espera un patrón string, no un número
    expect(opToCode({ kind: "filter", column: "c", op: "contains", value: "12" })).toContain("12");
  });

  it("startswith / endswith / isnull / notnull", () => {
    expect(opToCode({ kind: "filter", column: "c", op: "startswith", value: "A" })).toBe(
      'df = df[df["c"].astype(str).str.startswith("A", na=False)]',
    );
    expect(opToCode({ kind: "filter", column: "c", op: "endswith", value: "z" })).toBe(
      'df = df[df["c"].astype(str).str.endswith("z", na=False)]',
    );
    expect(opToCode({ kind: "filter", column: "c", op: "isnull", value: "" })).toBe(
      'df = df[df["c"].isna()]',
    );
    expect(opToCode({ kind: "filter", column: "c", op: "notnull", value: "" })).toBe(
      'df = df[df["c"].notna()]',
    );
  });
});

describe("opToCode — transformaciones", () => {
  it("sort", () => {
    expect(opToCode({ kind: "sort", column: "edad", ascending: false })).toBe(
      'df = df.sort_values("edad", ascending=False)',
    );
  });

  it("select y drop", () => {
    expect(opToCode({ kind: "select", columns: ["a", "b"] })).toBe('df = df[["a", "b"]]');
    expect(opToCode({ kind: "drop", columns: ["a"] })).toBe('df = df.drop(columns=["a"])');
  });

  it("rename", () => {
    expect(opToCode({ kind: "rename", column: "a", to: "b" })).toBe(
      'df = df.rename(columns={"a": "b"})',
    );
  });

  it("dropna con y sin columna", () => {
    expect(opToCode({ kind: "dropna", column: "a" })).toBe('df = df.dropna(subset=["a"])');
    expect(opToCode({ kind: "dropna", column: null })).toBe("df = df.dropna()");
  });

  it("fillna en sus cuatro variantes", () => {
    expect(opToCode({ kind: "fillna", column: "s", strategy: "value", value: "0" })).toBe(
      'df["s"] = df["s"].fillna(0)',
    );
    expect(opToCode({ kind: "fillna", column: "s", strategy: "value", value: "N/A" })).toBe(
      'df["s"] = df["s"].fillna("N/A")',
    );
    expect(opToCode({ kind: "fillna", column: "s", strategy: "zero", value: "" })).toBe(
      'df["s"] = df["s"].fillna(0)',
    );
    expect(opToCode({ kind: "fillna", column: "s", strategy: "mean", value: "" })).toBe(
      'df["s"] = df["s"].fillna(df["s"].mean())',
    );
    expect(opToCode({ kind: "fillna", column: "s", strategy: "median", value: "" })).toBe(
      'df["s"] = df["s"].fillna(df["s"].median())',
    );
  });

  it("compute con columna y con número", () => {
    expect(
      opToCode({ kind: "compute", name: "t", left: "a", operator: "+", right: "b", rightIsColumn: true }),
    ).toBe('df["t"] = df["a"] + df["b"]');
    expect(
      opToCode({ kind: "compute", name: "t", left: "a", operator: "*", right: "1.21", rightIsColumn: false }),
    ).toBe('df["t"] = df["a"] * 1.21');
  });

  it("convert a número, texto y fecha", () => {
    expect(opToCode({ kind: "convert", column: "c", to: "number" })).toBe(
      'df["c"] = pd.to_numeric(df["c"], errors="coerce")',
    );
    expect(opToCode({ kind: "convert", column: "c", to: "datetime" })).toBe(
      'df["c"] = pd.to_datetime(df["c"], errors="coerce")',
    );
    expect(opToCode({ kind: "convert", column: "c", to: "text" })).toBe('df["c"] = df["c"].astype(str)');
  });

  it("text transforms", () => {
    expect(opToCode({ kind: "text", column: "c", transform: "strip" })).toBe(
      'df["c"] = df["c"].astype(str).str.strip()',
    );
  });
});

describe("opToCode — análisis", () => {
  it("groupby multinivel con varias métricas usa nombres seguros", () => {
    const code = opToCode({
      kind: "groupby",
      by: ["depto", "ciudad"],
      aggs: [
        { target: "salario", func: "mean" },
        { target: "salario", func: "count" },
      ],
    });
    expect(code).toBe(
      'df = df.groupby(["depto", "ciudad"], as_index=False).agg(**{"salario_media": ("salario", "mean"), "salario_recuento": ("salario", "count")})',
    );
  });

  it("groupby desambigua métricas repetidas", () => {
    const code = opToCode({
      kind: "groupby",
      by: ["d"],
      aggs: [
        { target: "x", func: "sum" },
        { target: "x", func: "sum" },
      ],
    });
    expect(code).toContain('"x_suma": ("x", "sum")');
    expect(code).toContain('"x_suma_2": ("x", "sum")');
  });

  it("groupby admite columnas con espacios y acentos (forma **{})", () => {
    const code = opToCode({
      kind: "groupby",
      by: ["año fiscal"],
      aggs: [{ target: "importe total", func: "sum" }],
    });
    expect(code).toContain('"importe total_suma": ("importe total", "sum")');
  });

  it("pivot genera pivot_table + aplanado de columnas", () => {
    const code = opToCode({ kind: "pivot", index: "depto", columns: "ciudad", values: "salario", agg: "mean" });
    const lines = code.split("\n");
    expect(lines[0]).toBe(
      'df = pd.pivot_table(df, index="depto", columns="ciudad", values="salario", aggfunc="mean").reset_index()',
    );
    expect(lines[1]).toBe("df.columns = [str(c) for c in df.columns]");
  });

  it("valueCounts incluye los vacíos", () => {
    expect(opToCode({ kind: "valueCounts", column: "c" })).toBe(
      'df = df["c"].value_counts(dropna=False).reset_index()',
    );
  });

  it("merge lee el segundo archivo y cruza", () => {
    const code = opToCode({ kind: "merge", file: "ventas.csv", leftOn: "id", rightOn: "id_cliente", how: "left" });
    expect(code).toBe(
      'df_aux = pd.read_csv("ventas.csv")\ndf = df.merge(df_aux, left_on="id", right_on="id_cliente", how="left")',
    );
  });

  it("merge con Excel usa read_excel", () => {
    expect(
      opToCode({ kind: "merge", file: "ventas.xlsx", leftOn: "id", rightOn: "id", how: "inner" }),
    ).toContain('pd.read_excel("ventas.xlsx")');
  });

  it("conditional usa np.where", () => {
    expect(
      opToCode({
        kind: "conditional",
        name: "nivel",
        column: "salario",
        op: ">",
        value: "50000",
        ifTrue: "alto",
        ifFalse: "normal",
      }),
    ).toBe('df["nivel"] = np.where(df["salario"] > 50000, "alto", "normal")');
  });

  it("datepart año y día de la semana", () => {
    expect(opToCode({ kind: "datepart", column: "f", part: "year", name: "año" })).toBe(
      'df["año"] = pd.to_datetime(df["f"], errors="coerce").dt.year',
    );
    expect(opToCode({ kind: "datepart", column: "f", part: "weekday", name: "dia" })).toBe(
      'df["dia"] = pd.to_datetime(df["f"], errors="coerce").dt.day_name()',
    );
  });
});

describe("opToCode — operaciones nuevas", () => {
  it("round", () => {
    expect(opToCode({ kind: "round", column: "precio", decimals: 2 })).toBe(
      'df["precio"] = df["precio"].round(2)',
    );
  });

  it("replace exacto trata números como números", () => {
    expect(opToCode({ kind: "replace", column: "c", find: "3", replaceWith: "30", mode: "exact" })).toBe(
      'df["c"] = df["c"].replace({3: 30})',
    );
    expect(
      opToCode({ kind: "replace", column: "c", find: "N/A", replaceWith: "", mode: "exact" }),
    ).toBe('df["c"] = df["c"].replace({"N/A": ""})');
  });

  it("replace de subcadena no usa regex", () => {
    expect(
      opToCode({ kind: "replace", column: "c", find: "a.b", replaceWith: "x", mode: "substring" }),
    ).toBe('df["c"] = df["c"].astype(str).str.replace("a.b", "x", regex=False)');
  });

  it("limit head/tail/sample", () => {
    expect(opToCode({ kind: "limit", mode: "head", n: 10 })).toBe("df = df.head(10)");
    expect(opToCode({ kind: "limit", mode: "tail", n: 5 })).toBe("df = df.tail(5)");
    expect(opToCode({ kind: "limit", mode: "sample", n: 7 })).toBe(
      "df = df.sample(n=min(7, len(df)), random_state=42)",
    );
  });

  it("running cumsum/diff/pct_change", () => {
    expect(opToCode({ kind: "running", column: "v", what: "cumsum", name: "acum" })).toBe(
      'df["acum"] = df["v"].cumsum()',
    );
    expect(opToCode({ kind: "running", column: "v", what: "pct_change", name: "pct" })).toBe(
      'df["pct"] = df["v"].pct_change()',
    );
  });

  it("concat une dos columnas con separador", () => {
    expect(opToCode({ kind: "concat", name: "full", left: "a", right: "b", sep: " - " })).toBe(
      'df["full"] = df["a"].astype(str) + " - " + df["b"].astype(str)',
    );
  });

  it("custom devuelve el código tal cual", () => {
    expect(opToCode({ kind: "custom", code: 'df = df[df["x"] > 1]' })).toBe('df = df[df["x"] > 1]');
  });

  it("convert a entero, booleano y categoría", () => {
    expect(opToCode({ kind: "convert", column: "c", to: "integer" })).toBe(
      'df["c"] = pd.to_numeric(df["c"], errors="coerce").astype("Int64")',
    );
    expect(opToCode({ kind: "convert", column: "c", to: "category" })).toBe(
      'df["c"] = df["c"].astype("category")',
    );
    const boolCode = opToCode({ kind: "convert", column: "c", to: "boolean" });
    expect(boolCode).toContain(".str.lower().isin(");
    expect(boolCode).toContain('"true"');
    expect(boolCode).toContain('"sí"');
  });
});

describe("buildScript", () => {
  const filterStep: Step = { id: "1", op: { kind: "filter", column: "a", op: ">", value: "1" } };
  const condStep: Step = {
    id: "2",
    op: { kind: "conditional", name: "n", column: "a", op: ">", value: "1", ifTrue: "sí", ifFalse: "no" },
  };

  it("solo importa numpy cuando hace falta", () => {
    expect(buildScript([filterStep], "f.csv")).not.toContain("import numpy");
    expect(buildScript([condStep], "f.csv")).toContain("import numpy as np");
  });

  it("importa numpy si un paso de código propio usa np.", () => {
    const customStep: Step = { id: "3", op: { kind: "custom", code: 'df["x"] = np.log(df["y"])' } };
    expect(buildScript([customStep], "f.csv")).toContain("import numpy as np");
  });

  it("usa read_excel para archivos Excel", () => {
    expect(buildScript([], "datos.xlsx")).toContain('pd.read_excel("datos.xlsx")');
    expect(buildScript([], "datos.csv")).toContain('pd.read_csv("datos.csv")');
  });

  it("termina exportando el resultado", () => {
    expect(buildScript([], "f.csv")).toContain('df.to_csv("resultado.csv", index=False)');
  });
});

describe("recetas", () => {
  it("exporta e importa los pasos (ida y vuelta)", () => {
    const ops: Operation[] = [
      { kind: "filter", column: "a", op: ">", value: "1" },
      { kind: "sort", column: "a", ascending: true },
    ];
    const steps: Step[] = ops.map((op, i) => ({ id: String(i), op }));
    const parsed = parseRecipe(recipeToJson(steps));
    expect(parsed).toEqual(ops);
  });

  it("rechaza JSON que no es una receta", () => {
    expect(() => parseRecipe('{"foo": 1}')).toThrow();
    expect(() => parseRecipe('{"app": "otra-app", "steps": []}')).toThrow();
  });

  it("rechaza JSON inválido", () => {
    expect(() => parseRecipe("no es json")).toThrow();
  });
});

describe("opLabel y aggName", () => {
  it("describe los pasos en lenguaje natural", () => {
    expect(opLabel({ kind: "filter", column: "edad", op: ">", value: "30" })).toBe(
      "Filtrar: edad es mayor que 30",
    );
    expect(
      opLabel({ kind: "groupby", by: ["depto"], aggs: [{ target: "salario", func: "mean" }] }),
    ).toBe("Agrupar por depto: media de salario");
    expect(opLabel({ kind: "dropDuplicates" })).toBe("Quitar filas duplicadas");
  });

  it("aggName combina columna y función en español", () => {
    expect(aggName("salario", "mean")).toBe("salario_media");
    expect(aggName("ventas", "sum")).toBe("ventas_suma");
  });
});
