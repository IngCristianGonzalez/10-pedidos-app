export type Rol = "admin" | "mesero" | "cocina" | "caja";

export type Usuario = {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
};

/** Categoría administrable desde Productos (ids en minúscula, ej. "bebidas"). */
export type CategoriaProducto = string;

export const CATEGORIAS_DEFAULT: CategoriaProducto[] = ["papas", "hamburguesas", "perros", "salchipapas", "bebidas", "combos", "conos", "otros"];

/** Combos y conos: al agregarlos se escoge la bebida incluida. */
export function requiereBebida(categoria: string): boolean {
  return categoria === "combos" || categoria === "conos";
}

export type Producto = {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: CategoriaProducto;
  imagen: string;
  disponible: boolean;
  createdAt: string;
};

// Sin estados de preparación: al crear va directo a cocina (ticket) y a caja (pendiente).
// Solo se cierra a pagado (cobra) o cancelado.
export type EstadoPedido = "pendiente" | "pagado" | "cancelado";

/** Pedidos viejos guardados con estados anteriores (en_preparacion/listo/entregado) se ven como pendientes. */
export function normalizarEstadoPedido(estado: unknown): EstadoPedido {
  return estado === "pagado" || estado === "cancelado" ? estado : "pendiente";
}

export type MedioPago = "efectivo" | null; // único método válido: efectivo

export type DetallePedido = {
  /** Id de línea en el carrito (permite 2 líneas del mismo producto con bebidas distintas). */
  id?: string;
  productoId: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  /** Solo combos: bebidas elegidas por unidad (ej. ["Coca-Cola 400ml", "Manzana 400ml"]). */
  bebidas?: string[];
};

/** Bebidas que incluye cada combo (el cliente escoge una al agregar). */
export const BEBIDAS_POR_COMBO = 1;

/** "Coca-Cola x2, Manzana x2" considerando la cantidad de combos de la línea. */
export function resumenBebidas(item: DetallePedido): string {
  if (!item.bebidas?.length) return "";
  const counts = new Map<string, number>();
  item.bebidas.forEach((b) => counts.set(b, (counts.get(b) ?? 0) + item.cantidad));
  return Array.from(counts.entries()).map(([b, n]) => (n > 1 ? `${b} x${n}` : b)).join(", ");
}

export type EstadoMesa = "disponible" | "ocupada" | "reservada";

export type Mesa = {
  id: string;
  numero: string; // "1","2","3"
  estado: EstadoMesa;
  capacidad: number;
  pedidoActivoIds: string[];
  updatedAt: string;
};

export type TicketCocina = {
  id: string;
  pedidoId: string;
  mesaId: string;
  numeroMesa: string;
  items: DetallePedido[];
  notas: string;
  impresoEn: string | null;
  reimpresiones: number;
  createdAt: string;
};

export type Factura = {
  id: string;
  consecutivo: string; // FAC-000001
  pedidoId: string;
  mesaId: string;
  numeroMesa: string;
  items: DetallePedido[];
  subtotal: number;
  ivaIncluido: number;
  total: number;
  medioPago: MedioPago;
  createdAt: string;
  impreso: boolean;
};

export type Pedido = {
  id: string;
  mesa: string;
  mesaId: string | null;
  items: DetallePedido[];
  estado: EstadoPedido;
  total: number;
  notas: string;
  medioPago: MedioPago;
  creadoPor: string; // usuario id
  esQr: boolean;
  ticketCocinaId: string | null;
  facturaId: string | null;
  createdAt: string;
  updatedAt: string;
};

export const ROLES_LABEL: Record<Rol, string> = {
  admin: "Admin",
  mesero: "Mesero",
  cocina: "Cocina",
  caja: "Caja",
};

export const ESTADOS_LABEL: Record<EstadoPedido, string> = {
  pendiente: "Pendiente",
  pagado: "Pagado",
  cancelado: "Cancelado",
};

export const ESTADOS_MESA_LABEL: Record<EstadoMesa, string> = {
  disponible: "Disponible",
  ocupada: "Ocupada",
  reservada: "Reservada",
};

export const ESTADOS_MESA_COLOR: Record<EstadoMesa, string> = {
  disponible: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ocupada: "bg-orange-50 text-orange-700 border-orange-200",
  reservada: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

export const ESTADOS_COLOR: Record<EstadoPedido, string> = {
  pendiente: "bg-yellow-100 text-yellow-800 border-yellow-300",
  pagado: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelado: "bg-red-100 text-red-800 border-red-300",
};
