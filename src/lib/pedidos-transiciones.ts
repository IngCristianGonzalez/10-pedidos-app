import type { EstadoPedido } from "@/types";

// Sin estados de preparación: pendiente se cierra directo a pagado (caja cobra)
// o cancelado. pendiente -> pendiente solo para prepago por transferencia
// (registra medioPago/factura sin cambiar el estado visible en cocina/caja).
const TRANSICIONES: Record<EstadoPedido, EstadoPedido[]> = {
  pendiente: ["pendiente", "pagado", "cancelado"],
  pagado: [],
  cancelado: [],
};

export function esTransicionValida(de: EstadoPedido, a: EstadoPedido): boolean {
  return (TRANSICIONES[de] ?? []).includes(a);
}

export function puedeEditarPedido(estado: EstadoPedido): boolean {
  return estado !== "pagado" && estado !== "cancelado";
}
