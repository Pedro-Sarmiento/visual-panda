import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import Modal from "@/components/Modal";

describe("Modal", () => {
  it("muestra el título y el contenido", () => {
    render(
      <Modal title="Mi título" onClose={() => {}}>
        <p>contenido</p>
      </Modal>,
    );
    expect(screen.getByText("Mi título")).toBeInTheDocument();
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });

  it("se cierra con Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal title="t" onClose={onClose}>
        <p>x</p>
      </Modal>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("se cierra al pulsar el fondo pero no el contenido", () => {
    const onClose = vi.fn();
    render(
      <Modal title="t" onClose={onClose}>
        <p>dentro</p>
      </Modal>,
    );
    fireEvent.click(screen.getByText("dentro"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("tiene botón de cerrar accesible", () => {
    const onClose = vi.fn();
    render(
      <Modal title="t" onClose={onClose}>
        <p>x</p>
      </Modal>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
