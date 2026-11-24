"use client";
import { useEffect } from "react";

/**
 * Posa en marxa cada dibuix de la portada quan entra a la pantalla, un sol
 * cop (la classe `es-veu`; el moviment és a globals.css). No pinta res.
 */
export function AnimaDibuixos() {
  useEffect(() => {
    const dibuixos = Array.from(document.querySelectorAll(".idea__dibuix"));
    if (!("IntersectionObserver" in window)) {
      dibuixos.forEach((d) => d.classList.add("es-veu"));
      return;
    }
    const observador = new IntersectionObserver((entrades) => {
      for (const e of entrades) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("es-veu");
        observador.unobserve(e.target);
      }
    }, { threshold: 0.4 });
    dibuixos.forEach((d) => observador.observe(d));
    return () => observador.disconnect();
  }, []);
  return null;
}
