"use client";
import { formatDate } from "@/lib/utils";
import type { PaperSize } from "@/lib/print";
import { resumenBebidas, TicketCocina } from "@/types";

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
      className="bg-white mx-auto text-black"
      style={{
        width: paper,
        maxWidth: "none",
        padding: small ? "8px 7px" : "14px 12px",
        fontFamily: "system-ui, -apple-system, Helvetica, Arial, sans-serif",
        fontSize: small ? "11.5px" : "12.5px",
        lineHeight: "1.45",
      }}
    >
      <div className="text-center border-b-2 border-black border-dashed pb-3 mb-3">
        <p className="font-black tracking-tight" style={{ fontSize: small ? "16px" : "18px", lineHeight: 1 }}>GIGI PAPAS</p>
        <p className="font-bold tracking-[0.18em]" style={{ fontSize: "10px", marginTop: "2px" }}>COCINA</p>
        <p className="font-black" style={{ fontSize: small ? "15px" : "17px", marginTop: "8px", letterSpacing: "0.04em" }}>MESA {ticket.numeroMesa}</p>
        <p className="font-medium break-all" style={{ fontSize: "10px", marginTop: "2px" }}>{ticket.pedidoId} · {formatDate(ticket.createdAt)}</p>
        <p className="font-medium" style={{ fontSize: "10px", marginTop: "2px" }}>Caja → Cocina</p>
      </div>
      <div className="space-y-0">
        {ticket.items.map((i) => (
          <div key={`${i.productoId}-${i.bebidas ? i.bebidas.join("|") : ""}`} className="flex justify-between gap-3 border-b border-dotted border-black/30" style={{ padding: "7px 0" }}>
            <span className="break-words" style={{ fontSize: small ? "12.5px" : "13.5px" }}>
              <span className="font-black block">{i.cantidad}× {i.nombre}</span>
              {i.bebidas && i.bebidas.length > 0 && <span className="font-bold block" style={{ fontSize: small ? "10.5px" : "11.5px" }}>Bebidas: {resumenBebidas(i)}</span>}
            </span>
            <span className="font-black shrink-0 tabular-nums" style={{ fontSize: small ? "12.5px" : "13.5px" }}>{i.cantidad}</span>
          </div>
        ))}
      </div>
      {ticket.notas && (
        <div className="mt-3 border-2 border-black p-2.5">
          <p className="font-black" style={{ fontSize: "11px" }}>NOTAS:</p>
          <p className="whitespace-pre-wrap break-words font-medium" style={{ fontSize: "11.5px", marginTop: "3px" }}>{ticket.notas}</p>
        </div>
      )}
      <div className="text-center border-t-2 border-black border-dashed mt-4 pt-3">
        <p className="font-black tracking-widest" style={{ fontSize: "11px" }}>✂ CORTAR AQUÍ ✂</p>
        <p className="font-medium" style={{ fontSize: "9px", marginTop: "4px" }}>Ticket completo · {paper} · IVA incluido</p>
        <p className="font-medium" style={{ fontSize: "9px" }}>Reimpresiones: {ticket.reimpresiones}</p>
      </div>
    </div>
  );
}
