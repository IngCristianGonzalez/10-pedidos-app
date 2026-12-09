"use client";
import { formatDate } from "@/lib/utils";
import type { PaperSize } from "@/lib/print";
import { TicketCocina } from "@/types";

export function TicketCocinaPrint({
  ticket,
  paper = "80mm",
  id = `print-cocina-${ticket.id}`,
}: {
  ticket: TicketCocina;
  paper?: PaperSize;
  id?: string;
}) {
  const small = paper === "58mm";
  return (
    <div
      id={id}
      className="bg-white mx-auto font-mono text-black leading-tight"
      style={{ width: paper, maxWidth: "none", padding: small ? "6px" : "12px", fontSize: small ? "10px" : "11px" }}
    >
      <div className="text-center border-b-2 border-black border-dashed pb-2 mb-2">
        <p className="font-bold tracking-tight" style={{ fontSize: small ? "14px" : "16px" }}>GIGI PAPAS</p>
        <p className="text-[10px] tracking-widest">COCINA TICKET</p>
        <p className="font-bold mt-1" style={{ fontSize: small ? "12px" : "14px" }}>MESA {ticket.numeroMesa}</p>
        <p className="text-[10px] break-all">{ticket.pedidoId} • {formatDate(ticket.createdAt)}</p>
        <p className="text-[10px]">Impresion caja llevar a cocina</p>
      </div>
      <div className="space-y-1">
        {ticket.items.map((i) => (
          <div key={i.productoId} className="flex justify-between gap-2 border-b border-dotted border-zinc-300 py-1">
            <span className="font-bold break-words">{i.cantidad}x {i.nombre}</span>
            <span>{i.cantidad}</span>
          </div>
        ))}
      </div>
      {ticket.notas && (
        <div className="mt-2 border border-black p-2">
          <p className="font-bold">NOTAS:</p>
          <p className="whitespace-pre-wrap break-words">{ticket.notas}</p>
        </div>
      )}
      <div className="text-center border-t-2 border-black border-dashed mt-3 pt-2">
        <p className="font-bold">*** CORTAR AQUI ***</p>
        <p className="text-[9px]">Ticket completo por pedido {paper}</p>
        <p className="text-[9px]">Reimpresiones: {ticket.reimpresiones}</p>
      </div>
    </div>
  );
}
