/** Cabeceras de un CSV (suficiente para elegir la columna de cruce). */
export function csvHeaders(text: string): string[] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  return firstLine
    .split(",")
    .map((h) => h.trim().replace(/^"(.*)"$/, "$1"))
    .filter(Boolean);
}
