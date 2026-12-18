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

  // Ancho REAL imprimible: bobina 58mm imprime ~48mm, bobina 80mm ~72mm.
  // Mandar el ticket al ancho de bobina completo lo recorta por el borde.
  // La caja va alineada a la izquierda (sin margin auto): el centrado dejaba
  // ~5mm de blanco a cada lado y, sumado al padding, se comía información.
  // XP-80 con papel de 58mm: el driver (papel 58mm) ya corre el área imprimible,
  // así que aquí no se suma offset extra; en 80mm se deja el margen del cabezal (4mm).
  const printable = paper === "58mm" ? "48mm" : "72mm";
  const margenIzq = paper === "58mm" ? "0mm" : "4mm";

  const iframe = document.createElement("iframe");
  iframe.id = "print-frame";
  iframe.style.cssText = `position:fixed;right:0;bottom:0;width:${paper};height:auto;min-height:60mm;border:0;visibility:hidden`;
  document.body.appendChild(iframe);

  const cleanup = () => iframe.remove();
  const win = iframe.contentWindow;
  if (!win) {
    cleanup();
    return;
  }
  const doc = win.document;
  // Construir el documento por DOM (sin doc.write): re-escribir el HTML como
  // string puede re-codificarlo y las térmicas/driver lo interpretan con otra
  // codepage -> "letras chinas" en tildes, ñ y símbolos.
  doc.head.innerHTML = "";
  doc.body.innerHTML = "";
  // Mismos CSS de la app (Tailwind) para que el clon se vea igual.
  for (const n of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (n.id !== "print-style") doc.head.appendChild(doc.importNode(n, true));
  }
  const style = doc.createElement("style");
  style.textContent = `
    @page { size: ${paper} auto; margin: 0; }
    html, body { width: ${paper} !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #${id} { width: ${printable} !important; max-width: none !important; margin: 0 0 0 ${margenIzq} !important; padding: 1.5mm 1mm 1.5mm 0.5mm !important; box-sizing: border-box !important; font-family: system-ui, -apple-system, Helvetica, Arial, sans-serif !important; }
  `;
  doc.head.appendChild(style);

  // Clon por nodos (sin pasar por HTML serializado) + texto a ASCII de una
  // sola codepage: sin tildes/ñ/símbolos raros que el driver pueda decodificar mal.
  const clone = doc.importNode(el, true) as HTMLElement;
  const walker = doc.createTreeWalker(clone, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    n.textContent = (n.textContent ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\x20-\x7E]/g, (c) => (c === "•" ? "-" : c));
  }
  doc.body.appendChild(clone);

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
