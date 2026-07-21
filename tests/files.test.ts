import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmLargeFile, LARGE_FILE_BYTES } from "@/lib/files";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("confirmLargeFile", () => {
  it("deja pasar los archivos pequeños sin preguntar", () => {
    const confirm = vi.spyOn(window, "confirm");
    expect(confirmLargeFile({ name: "datos.csv", size: 1024 })).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("el límite exacto de 50 MB no dispara el aviso", () => {
    const confirm = vi.spyOn(window, "confirm");
    expect(confirmLargeFile({ name: "datos.csv", size: LARGE_FILE_BYTES })).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("avisa por encima de 50 MB e indica el tamaño en MB", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    expect(confirmLargeFile({ name: "enorme.csv", size: 80 * 1024 * 1024 })).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0][0]).toContain("80 MB");
    expect(confirm.mock.calls[0][0]).toContain("enorme.csv");
  });

  it("si el usuario cancela, el archivo no se carga", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    expect(confirmLargeFile({ name: "enorme.csv", size: 80 * 1024 * 1024 })).toBe(false);
  });
});
