"use client";
import { useStore } from "@/lib/store";
import { printElement, usePaperSize } from "@/lib/print";
import { PaperSizeSelector } from "@/components/print/paper-selector";
import { TicketCocinaPrint } from "@/components/print/ticket-cocina";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ESTADOS_COLOR, ESTADOS_LABEL } from "@/types";
import { formatDate } from "@/lib/utils";
import { useEffect, useState } from "react";

export default function CocinaPage() {
  const { pedidos, ticketsCocina, updateTicketCocina } = useStore();
  const [paper, setPaper] = usePaperSize();
  const ticketDe = (p: (typeof pedidos)[number]) =>
    ticketsCocina.find((tk) => tk.id === p.ticketCocinaId) || ticketsCocina.find((tk) => tk.pedidoId === p.id) || null;
  const printTicket = (pedidoId: string) => {
    const tk = ticketsCocina.find((x) => x.pedidoId === pedidoId);
    if (!tk) return;
    printElement(`print-cocina-${tk.id}`, paper);
    updateTicketCocina(tk.id, { impresoEn: new Date().toISOString(), reimpresiones: tk.impresoEn ? tk.reimpresiones + 1 : 0 });
  };
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  // Sin estados de preparación: todo pedido nuevo llega aquí como pendiente.
  // Cocina solo lo ve y lo imprime; caja lo cobra directo (pendiente -> pagado).
  const pendientes = pedidos.filter((p) => p.estado === "pendiente").sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));

  const minutes = (iso: string) => Math.floor((now - +new Date(iso)) / 60000);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Cocina</h1>
        <PaperSizeSelector value={paper} onChange={setPaper} />
        <span className="bg-amber-100 border border-amber-200 px-3 py-1 rounded-full font-medium tracking-tight tabular-nums text-xs self-start">{pendientes.length} pendientes</span>
      </div>

      <p className="text-sm text-zinc-500">Los pedidos llegan directo al crearlos. Imprime el ticket de cocina; el cobro lo hace caja.</p>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {pendientes.length === 0 && <p className="text-sm text-zinc-400 bg-white border border-dashed rounded-2xl p-4 text-center md:col-span-2 xl:col-span-3">Sin pedidos pendientes</p>}
        {pendientes.map((p) => {
          const tk = ticketDe(p);
          return (
            <div key={p.id} className="bg-white rounded-2xl border border-black/[0.06] p-4 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-semibold tracking-tight">Mesa {p.mesa} <span className="text-zinc-400 font-normal">• {p.id}</span></p>
                  <p className="text-xs tracking-wide text-zinc-500">{formatDate(p.createdAt)} hace {minutes(p.createdAt)} min</p>
                  {p.medioPago === "transferencia" && (
                    <span className="inline-block mt-1 text-[10px] bg-blue-100 border border-blue-200 text-blue-700 px-2 py-0.5 rounded-full font-bold">Prepago transferencia</span>
                  )}
                </div>
                <Badge className={ESTADOS_COLOR[p.estado]}>{ESTADOS_LABEL[p.estado]}</Badge>
              </div>
              <ul className="mt-3 space-y-1">
                {p.items.map((i) => (
                  <li key={i.productoId} className="flex justify-between text-[13px] bg-zinc-50 rounded-xl px-2.5 py-1.5">
                    <span className="tracking-tight">{i.cantidad}x {i.nombre}</span><span className="font-semibold tabular-nums">{i.cantidad}</span>
                  </li>
                ))}
              </ul>
              {p.notas && <p className="text-xs mt-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 tracking-tight">Notas: {p.notas}</p>}
              <div className="mt-3">
                {tk
                  ? <Button size="sm" variant="secondary" onClick={() => printTicket(p.id)}>{tk.impresoEn ? `Reimprimir cocina ${paper}` : `Imprimir cocina ${paper}`}</Button>
                  : <span className="text-xs text-zinc-400">Sin ticket de cocina</span>}
              </div>
            </div>
          );
        })}
      </div>

      {ticketsCocina.map((tk) => (
        <div key={tk.id} className="hidden print:block">
          <TicketCocinaPrint ticket={tk} paper={paper} />
        </div>
      ))}
    </div>
  );
}
