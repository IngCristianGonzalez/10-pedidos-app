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
      className="bg-white mx-auto text-black"
      style={{
        width: paper,
        maxWidth: "none",
        padding: small ? "8px 7px" : "14px 12px",
        fontFamily: "system-ui, -apple-system, Helvetica, Arial, sans-serif",
        fontSize: small ? "11.5px" : "12.5px",
        lineHeight: "1.45",
        letterSpacing: "0.01em",
      }}
    >
      <div className="text-center border-b-2 border-black pb-3 mb-3">
        <div className="flex justify-center mb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-gigi.jpeg"
            alt="Gigi Papas"
            style={{ width: small ? "13mm" : "17mm", height: small ? "13mm" : "17mm", objectFit: "cover" }}
            className="rounded-full border-2 border-[#FF6B00]"
          />
        </div>
        <p className="font-black tracking-tight text-[#FF6B00]" style={{ fontSize: small ? "17px" : "19px", lineHeight: 1 }}>GIGI PAPAS</p>
        <p className="font-bold tracking-[0.18em]" style={{ fontSize: "10.5px", marginTop: "2px" }}>COMIDAS RAPIDAS</p>
        <p className="font-medium text-black" style={{ fontSize: "9.5px", marginTop: "4px" }}>NIT 900.000.000 · Dir por definir · Tel 300 000 0000</p>
        <p className="font-black break-all" style={{ fontSize: small ? "12px" : "13px", marginTop: "8px", letterSpacing: "0.04em" }}>FACTURA {factura.consecutivo}</p>
        <p className="font-medium break-all" style={{ fontSize: "10px", marginTop: "2px" }}>{formatDate(factura.createdAt)} · Mesa {factura.numeroMesa} · {factura.pedidoId}</p>
      </div>
      <div className="space-y-2">
        {factura.items.map((i) => (
          <div key={i.productoId} className="flex justify-between gap-3" style={{ padding: "3px 0" }}>
            <span className="break-words font-medium" style={{ fontSize: small ? "11.5px" : "12px" }}>{i.cantidad}× {i.nombre}</span>
            <span className="tabular-nums shrink-0 font-bold" style={{ fontSize: small ? "11.5px" : "12px" }}>{formatCOP(i.subtotal)}</span>
          </div>
        ))}
      </div>
      <div className="border-t-2 border-black mt-3 pt-3 space-y-1.5">
        <div className="flex justify-between font-medium"><span>Subtotal</span><span className="tabular-nums font-bold">{formatCOP(factura.subtotal)}</span></div>
        <div className="flex justify-between"><span style={{ fontSize: "10.5px" }}>IVA incluido (19%)</span><span className="tabular-nums" style={{ fontSize: "10.5px" }}>{formatCOP(factura.ivaIncluido)}</span></div>
        <div className="flex justify-between font-black border-t-2 border-black pt-2" style={{ fontSize: small ? "15px" : "17px" }}><span>TOTAL</span><span className="tabular-nums">{formatCOP(factura.total)}</span></div>
        <div className="flex justify-between font-bold" style={{ fontSize: "11px", marginTop: "6px" }}><span>Medio pago</span><span className="capitalize">{factura.medioPago}</span></div>
      </div>
      <p className="text-center font-bold border-t border-dashed border-black pt-3" style={{ fontSize: "10px", marginTop: "12px", lineHeight: 1.3 }}>Gracias por tu compra · IVA incluido · Conserve esta factura</p>
      <p className="text-center font-medium text-black" style={{ fontSize: "8.5px", marginTop: "4px" }}>{paper} · Solo en caja · No válido DIAN hasta Fase 2</p>
    </div>
  );
}
