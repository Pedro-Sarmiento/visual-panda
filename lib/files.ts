/** Por encima de este tamaño, todo-en-el-navegador empieza a ser arriesgado. */
export const LARGE_FILE_BYTES = 50 * 1024 * 1024;

/**
 * Avisa antes de cargar archivos muy grandes: todo se procesa en la memoria
 * de la pestaña y un archivo enorme puede llegar a tumbarla. Devuelve true
 * si se puede continuar (archivo pequeño o el usuario acepta el riesgo).
 */
export function confirmLargeFile(file: { name: string; size: number }): boolean {
  if (file.size <= LARGE_FILE_BYTES) return true;
  const mb = Math.round(file.size / (1024 * 1024));
  return window.confirm(
    `"${file.name}" ocupa ${mb} MB. Visual Panda procesa todo en la memoria del navegador ` +
      "y con archivos tan grandes la pestaña puede volverse lenta o llegar a cerrarse. " +
      "¿Quieres cargarlo de todas formas?",
  );
}
