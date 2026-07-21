"use client";

import { useEffect, type RefObject } from "react";
import Lenis from "lenis";

/**
 * Scroll suave (Lenis) sobre un contenedor con overflow propio.
 * El contenedor debe tener un único hijo directo que actúe de contenido.
 */
export function useLenis(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const wrapper = ref.current;
    const content = wrapper?.firstElementChild as HTMLElement | null;
    if (!enabled || !wrapper || !content) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({ wrapper, content, duration: 0.9 });
    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, [ref, enabled]);
}
