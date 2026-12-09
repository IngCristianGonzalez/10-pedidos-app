"use client";
import { formatCOP, formatDate } from "@/lib/utils";
import type { PaperSize } from "@/lib/print";
import { Factura } from "@/types";

export function FacturaPrint({
  factura,
  paper = "80mm",
  id = "print-factura",
}: {
  factura: Factura;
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
      <div className="text-center border-b border-black pb-2 mb-2">
        <div className="flex justify-center mb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-gigi.jpeg"
            alt="Gigi Papas"
            style={{ width: small ? "12mm" : "16mm", height: small ? "12mm" : "16mm", objectFit: "cover" }}
            className="rounded-full border-2 border-[#FF6B00]"
          />
        </div>
        <p className="font-bold tracking-tight text-[#FF6B00]" style={{ fontSize: small ? "14px" : "16px" }}>GIGI PAPAS</p>
        <p className="text-[10px] tracking-widest">COMIDAS RAPIDAS</p>
        <p className="text-[9px]">NIT 900.000.000 Dir por definir Tel 300 000 0000</p>
        <p className="font-bold mt-1 break-all">FACTURA DE VENTA {factura.consecutivo}</p>
        <p className="text-[10px] break-all">{formatDate(factura.createdAt)} Mesa {factura.numeroMesa} Pedido {factura.pedidoId}</p>
      </div>
      <div className="space-y-1">
        {factura.items.map((i) => (
          <div key={i.productoId} className="flex justify-between gap-2">
            <span className="break-words">{i.cantidad}x {i.nombre}</span><span className="tabular-nums shrink-0">{formatCOP(i.subtotal)}</span>
          </div>
        ))}
      </div>
      <div className="border-t border-black mt-2 pt-2 space-y-1">
        <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatCOP(factura.subtotal)}</span></div>
        <div className="flex justify-between text-[10px] text-zinc-600"><span>IVA incluido (19%)</span><span className="tabular-nums">{formatCOP(factura.ivaIncluido)}</span></div>
        <div className="flex justify-between font-bold border-t pt-1" style={{ fontSize: small ? "12px" : "13px" }}><span>TOTAL</span><span className="tabular-nums">{formatCOP(factura.total)}</span></div>
        <div className="flex justify-between text-[10px]"><span>Medio pago</span><span className="capitalize">{factura.medioPago}</span></div>
      </div>
      <p className="text-center text-[9px] mt-3 border-t border-dashed pt-2">Gracias por tu compra IVA incluido Conserve esta factura</p>
      <p className="text-center text-[8px] text-zinc-400">{paper} impresion solo en caja No valido DIAN hasta Fase 2</p>
    </div>
  );
}
