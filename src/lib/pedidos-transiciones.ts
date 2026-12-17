import type { EstadoPedido } from "@/types";

// Sin estados de preparación: pendiente se cierra directo a pagado (caja cobra en efectivo)
// o cancelado. pendiente -> pendiente solo para agregar notas (devolución) sin cambiar el estado.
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
