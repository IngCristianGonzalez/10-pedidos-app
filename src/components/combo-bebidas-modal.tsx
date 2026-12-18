"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { BEBIDAS_POR_COMBO, type Producto } from "@/types";

/** Bebidas elegibles: productos de categoría bebidas disponibles; si no hay, lista base. */
export function opcionesBebidas(productos: Producto[]): string[] {
  const delMenu = productos.filter((p) => p.categoria === "bebidas" && p.disponible).map((p) => p.nombre);
  return delMenu.length > 0 ? delMenu : ["Coca-Cola 400ml", "Manzana 400ml", "Naranja 400ml", "Agua 600ml"];
}

/**
 * Al agregar un combo, el cliente escoge su bebida (BEBIDAS_POR_COMBO por unidad; hoy 1).
 * Con 1: toca la opción para elegirla (radio). Confirmar devuelve la bebida elegida.
 */
export function ComboBebidasModal({
  producto,
  opciones,
  onConfirm,
  onClose,
}: {
  producto: Producto | null;
  opciones: string[];
  onConfirm: (bebidas: string[]) => void;
  onClose: () => void;
}) {
  const [sel, setSel] = useState<Record<string, number>>({});
  if (!producto) return null;
  const total = Object.values(sel).reduce((a, n) => a + n, 0);
  const cambiar = (nombre: string, delta: number) =>
    setSel((prev) => {
      const actual = prev[nombre] ?? 0;
      const nuevo = Math.max(0, Math.min(BEBIDAS_POR_COMBO, actual + delta));
      if (total + delta > BEBIDAS_POR_COMBO) return prev;
      return { ...prev, [nombre]: nuevo };
    });
  const confirmar = () => {
    if (total !== BEBIDAS_POR_COMBO) return;
    const bebidas: string[] = [];
    opciones.forEach((o) => { for (let i = 0; i < (sel[o] ?? 0); i++) bebidas.push(o); });
    setSel({});
    onConfirm(bebidas);
  };
  return (
    <Modal
      open={!!producto}
      onClose={() => { setSel({}); onClose(); }}
      title={`Elige las bebidas de tu combo`}
      description={BEBIDAS_POR_COMBO === 1
        ? `${producto.nombre} trae 1 bebida incluida. Toca la que quieres.`
        : `${producto.nombre} trae ${BEBIDAS_POR_COMBO} bebidas. Puedes repetir la misma: ${total}/${BEBIDAS_POR_COMBO} elegidas.`}
      footer={
        <>
          <Button variant="outline" onClick={() => { setSel({}); onClose(); }} className="flex-1 md:flex-none">Cancelar</Button>
          <Button className="flex-1 md:flex-none bg-[#FF6B00] hover:bg-[#E55F00]" disabled={total !== BEBIDAS_POR_COMBO} onClick={confirmar}>
            Agregar combo{total === BEBIDAS_POR_COMBO ? "" : ` (${total}/${BEBIDAS_POR_COMBO})`}
          </Button>
        </>
      }
    >
      <div className="space-y-2 max-h-[50vh] overflow-auto">
        {opciones.map((o) => {
          const n = sel[o] ?? 0;
          if (BEBIDAS_POR_COMBO === 1) {
            return (
              <button
                key={o}
                type="button"
                onClick={() => setSel(n > 0 ? {} : { [o]: 1 })}
                aria-pressed={n > 0}
                className={`w-full min-h-[48px] flex items-center justify-between gap-2 border rounded-xl px-3 py-2.5 text-left transition active:scale-[0.99] ${n > 0 ? "border-[#FF6B00] bg-orange-50" : "hover:bg-zinc-50"}`}
              >
                <span className="font-bold text-sm tracking-tight">{o}</span>
                <span aria-hidden className={`h-6 w-6 shrink-0 rounded-full border-2 grid place-items-center ${n > 0 ? "border-[#FF6B00] bg-[#FF6B00] text-white text-xs font-black" : "border-zinc-300 text-transparent"}`}>✓</span>
              </button>
            );
          }
          return (
            <div key={o} className={`flex items-center justify-between gap-2 border rounded-xl px-3 py-2 ${n > 0 ? "border-[#FF6B00] bg-orange-50" : ""}`}>
              <p className="font-bold text-sm tracking-tight min-w-0 truncate">{o}</p>
              <div className="flex items-center gap-1 shrink-0">
                <Button type="button" size="sm" variant="outline" className="h-9 w-9 p-0 text-base" disabled={n === 0} onClick={() => cambiar(o, -1)} aria-label={`Quitar ${o}`}>−</Button>
                <span className="w-7 text-center text-sm font-black tabular-nums" aria-label={`Cantidad de ${o}`}>{n}</span>
                <Button type="button" size="sm" variant="outline" className="h-9 w-9 p-0 text-base" disabled={total >= BEBIDAS_POR_COMBO} onClick={() => cambiar(o, 1)} aria-label={`Agregar ${o}`}>+</Button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-zinc-400 mt-2">La elección viaja con el pedido: cocina la verá en el ticket.</p>
    </Modal>
  );
}
