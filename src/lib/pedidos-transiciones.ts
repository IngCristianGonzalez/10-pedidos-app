import type { EstadoPedido } from "@/types";

// Transiciones válidas. Caja puede cobrar (pagado) desde cualquier estado activo.
const TRANSICIONES: Record<EstadoPedido, EstadoPedido[]> = {
  pendiente: ["en_preparacion", "cancelado", "pagado"],
  en_preparacion: ["listo", "pendiente", "cancelado", "pagado"],
  listo: ["entregado", "en_preparacion", "pagado"],
  entregado: ["pagado"],
  pagado: [],
  cancelado: [],
};

export function esTransicionValida(de: EstadoPedido, a: EstadoPedido): boolean {
  return (TRANSICIONES[de] ?? []).includes(a);
}

export function puedeEditarPedido(estado: EstadoPedido): boolean {
  return estado !== "pagado" && estado !== "cancelado";
}
