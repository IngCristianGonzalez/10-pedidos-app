"use client";
import { useEffect, useState } from "react";

export type PaperSize = "58mm" | "80mm";

const PAPER_KEY = "gigi_print_paper_mm";

export function getSavedPaper(): PaperSize {
  try {
    return localStorage.getItem(PAPER_KEY) === "58mm" ? "58mm" : "80mm";
  } catch {
    return "80mm";
  }
}

/** Ancho de papel elegido por el negocio (58 u 80 mm), persistido por navegador. */
export function usePaperSize(): [PaperSize, (p: PaperSize) => void] {
  const [paper, setPaper] = useState<PaperSize>("80mm");
  useEffect(() => {
    setPaper(getSavedPaper());
  }, []);
  const choose = (p: PaperSize) => {
    setPaper(p);
    try {
      localStorage.setItem(PAPER_KEY, p);
    } catch {}
  };
  return [paper, choose];
}

/**
 * Imprime SOLO el elemento indicado, en un iframe aislado que contiene un
 * clon del ticket/factura con los mismos estilos de la página y su propio
 * @page del ancho elegido (58 u 80 mm, margen 0).
 *
 * Esto evita los problemas del enfoque visibility/display sobre la página
 * principal: ancestros con transform/filtros, otros tickets ocultos que
 * dejaban páginas en blanco y el @page de la página del dashboard.
 * El papel real se elige en el diálogo del navegador; @page pre-selecciona
 * el tamaño en Chrome (márgenes "Ninguno" si el driver lo pide).
 */
export function printElement(id: string, paper: PaperSize = "80mm") {
  const el = document.getElementById(id);
  if (!el) {
    console.warn(`[print] elemento no encontrado: #${id}`);
    return;
  }
  document.getElementById("print-frame")?.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "print-frame";
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(iframe);

  const cleanup = () => iframe.remove();
  const win = iframe.contentWindow;
  if (!win) {
    cleanup();
    return;
  }
  const doc = win.document;
  // Mismos CSS de la app (Tailwind) para que el clon se vea igual, sin el estilo de impresión global.
  const cssLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .filter((n) => n.id !== "print-style")
    .map((n) => n.outerHTML)
    .join("\n");
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8">${cssLinks}
<style>
  @page { size: ${paper} auto; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  #${id} { width: ${paper} !important; max-width: none !important; margin: 0 !important; padding: 2mm !important; box-sizing: border-box !important; }
</style></head><body>${el.outerHTML}</body></html>`);
  doc.close();

  const run = () => {
    win.focus();
    win.addEventListener("afterprint", cleanup, { once: true });
    try {
      win.print();
    } catch (e) {
      console.error("[print] error al imprimir:", e);
    }
    // Fallback si 'afterprint' no dispara (algunos navegadores móviles)
    setTimeout(cleanup, 30000);
  };
  if (doc.readyState === "complete") run();
  else win.addEventListener("load", run, { once: true });
}
