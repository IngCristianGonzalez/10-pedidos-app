"use client";
import { resumenBebidas, type DetallePedido } from "@/types";
import { formatCOP } from "./utils";

/** Normaliza a solo dígitos con indicativo Colombia (57) para wa.me */
export function normalizarWhatsApp(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.startsWith("57") && d.length >= 12) return d;
  if (d.length === 10) return `57${d}`;
  return d;
}

export function whatsappPedidoUrl(opts: {
  numero: string;
  pedidoId?: string;
  mesa?: string;
  nombre?: string;
  telefono?: string;
  direccion?: string;
  items: DetallePedido[];
  notas?: string;
}): string {
  const num = normalizarWhatsApp(opts.numero);
  const total = opts.items.reduce((a, i) => a + i.subtotal, 0);
  const lineas = opts.items.map((i) => `- ${i.cantidad}x ${i.nombre}${i.bebidas && i.bebidas.length > 0 ? ` [Bebidas: ${resumenBebidas(i)}]` : ""} (${formatCOP(i.subtotal)})`);
  const partes = [
    `Hola Gigi Papas, quiero hacer un pedido${opts.pedidoId ? ` ${opts.pedidoId}` : ""}:`,
    ...(opts.mesa ? [`Mesa: ${opts.mesa}`] : []),
    ...(opts.nombre ? [`Nombre: ${opts.nombre}`] : []),
    ...(opts.telefono ? [`Tel: ${opts.telefono}`] : []),
    ...(opts.direccion ? [`Dirección: ${opts.direccion}`] : []),
    "",
    ...lineas,
    "",
    `Total: ${formatCOP(total)}`,
    ...(opts.notas?.trim() ? [`Notas: ${opts.notas.trim()}`] : []),
  ];
  return `https://wa.me/${num}?text=${encodeURIComponent(partes.join("\n"))}`;
}
