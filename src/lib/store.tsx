"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Producto, Pedido, DetallePedido, Mesa, TicketCocina, Factura, EstadoPedido, MedioPago, normalizarEstadoPedido, CATEGORIAS_DEFAULT, CategoriaProducto } from "@/types";
import { slugCategoria } from "@/lib/utils";
import { PRODUCTOS_MOCK, PEDIDOS_MOCK, MESAS_MOCK } from "./mock-data";
import {
  getSupabase,
  isSupabaseConfigured,
  mapMesa,
  mapProducto,
  mapPedido,
  mapTicket,
  mapFactura,
} from "./supabase";

const STORAGE_PRODUCTOS = "gigi_productos";
const STORAGE_PEDIDOS = "gigi_pedidos";
const STORAGE_MESAS = "gigi_mesas";
const STORAGE_TICKETS = "gigi_tickets_cocina";
const STORAGE_FACTURAS = "gigi_facturas";
const STORAGE_CATEGORIAS = "gigi_categorias";

type StoreContextType = {
  productos: Producto[];
  pedidos: Pedido[];
  mesas: Mesa[];
  ticketsCocina: TicketCocina[];
  facturas: Factura[];
  hydrated: boolean;
  supabaseEnabled: boolean;
  categorias: CategoriaProducto[];
  addCategoria: (nombre: string) => Promise<{ ok: boolean; error?: string }>;
  deleteCategoria: (id: CategoriaProducto) => Promise<{ ok: boolean; error?: string }>;
  addProducto: (p: Producto) => Promise<{ ok: boolean; error?: string }>;
  updateProducto: (id: string, data: Partial<Producto>) => Promise<{ ok: boolean; error?: string }>;
  deleteProducto: (id: string) => Promise<{ ok: boolean; error?: string }>;
  // Toda escritura pasa por /api (service_role + validación). El cliente jamás
  // escribe directo a Supabase: la key anónima solo tiene permiso de lectura.
  crearPedido: (input: {
    mesa: string;
    items: DetallePedido[];
    notas: string;
    creadoPor: string;
    esQr: boolean;
  }) => Promise<{ ok: true; pedidoId: string } | { ok: false; error: string }>;
  avanzarPedido: (
    id: string,
    opts: { estado: EstadoPedido; medioPago?: MedioPago; notaRef?: string; crearFactura?: boolean }
  ) => Promise<{ ok: true; factura?: Factura } | { ok: false; error: string }>;
  deletePedido: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addMesa: (m: Mesa) => Promise<{ ok: boolean; error?: string }>;
  updateMesa: (id: string, data: Partial<Mesa>) => Promise<{ ok: boolean; error?: string }>;
  deleteMesa: (id: string) => Promise<{ ok: boolean; error?: string }>;
  /** Carga global: overlay en toda la app mientras hay una acción en curso. */
  cargando: boolean;
  textoCarga: string | null;
  conCarga: <T>(texto: string, trabajo: () => Promise<T>) => Promise<T>;
  addTicketCocina: (t: TicketCocina) => void;
  updateTicketCocina: (id: string, data: Partial<TicketCocina>) => void;
  resetMock: () => void;
};

const StoreContext = createContext<StoreContextType | null>(null);

// Llamada al API servidor (service_role). Nunca lanza: devuelve {ok:false}.
// Las lecturas siguen directas con la key anónima (solo-lectura por RLS).
async function apiMut<T>(path: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(path, init);
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) return { ok: false, error: json?.error || `Error ${res.status}` };
    return { ok: true, data: json.data as T };
  } catch (e) {
    return { ok: false, error: (e as Error).message || "Error de red" };
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [productos, setProductos] = useState<Producto[]>(PRODUCTOS_MOCK);
  const [categorias, setCategorias] = useState<CategoriaProducto[]>(CATEGORIAS_DEFAULT);
  const [pedidos, setPedidos] = useState<Pedido[]>(PEDIDOS_MOCK);
  const [mesas, setMesas] = useState<Mesa[]>(MESAS_MOCK);
  const [ticketsCocina, setTicketsCocina] = useState<TicketCocina[]>([]);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [numCargas, setNumCargas] = useState(0);
  const [textoCarga, setTextoCarga] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tipo: "ok" | "error"; msg: string } | null>(null);
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrarToast = (tipo: "ok" | "error", msg: string) => {
    setToast({ tipo, msg });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };
  // Envuelve cualquier trabajo async: muestra el overlay global durante la acción.
  const conCarga = React.useCallback(async <T,>(texto: string, trabajo: () => Promise<T>): Promise<T> => {
    setNumCargas((n) => n + 1);
    setTextoCarga(texto);
    try {
      return await trabajo();
    } finally {
      setNumCargas((n) => Math.max(0, n - 1));
    }
  }, []);

  // Initial load: Supabase if configured, else localStorage
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const sb = getSupabase();
      if (sb && isSupabaseConfigured) {
        try {
          const [mesasRes, productosRes, pedidosRes, ticketsRes, facturasRes, categoriasRes] = await Promise.all([
            sb.from("mesas").select("*").order("numero", { ascending: true }),
            sb.from("productos").select("*").order("created_at", { ascending: false }),
            sb.from("pedidos").select("*").order("created_at", { ascending: false }),
            sb.from("tickets_cocina").select("*").order("created_at", { ascending: false }),
            sb.from("facturas").select("*").order("created_at", { ascending: false }),
            sb.from("categorias").select("*").order("orden", { ascending: true }),
          ]);
          if (cancelled) return;
          if (mesasRes.error) console.error("[Supabase] mesas:", mesasRes.error.message);
          if (productosRes.error) console.error("[Supabase] productos:", productosRes.error.message);
          if (pedidosRes.error) console.error("[Supabase] pedidos:", pedidosRes.error.message);
          if (ticketsRes.error) console.error("[Supabase] tickets_cocina:", ticketsRes.error.message);
          if (facturasRes.error) console.error("[Supabase] facturas:", facturasRes.error.message);

          let mesasLoaded = mesasRes.data && mesasRes.data.length > 0 ? mesasRes.data.map((r: unknown) => mapMesa(r as Parameters<typeof mapMesa>[0])) : null;
          const pedidosLoaded = pedidosRes.data ? pedidosRes.data.map((r: unknown) => mapPedido(r as Parameters<typeof mapPedido>[0])) : null;

          if (mesasLoaded && pedidosLoaded) {
            // Reconcilia estado de cada mesa con sus pedidos reales: si tiene pedidos activos (no pagado/cancelado) debe estar ocupada
            const activosPorMesa = new Map<string, string[]>();
            for (const p of pedidosLoaded) {
              if (["pagado", "cancelado"].includes(p.estado)) continue;
              // agrupar por mesa.numero y mesaId
              for (const m of mesasLoaded) {
                if (m.numero === p.mesa || m.id === p.mesaId) {
                  if (!activosPorMesa.has(m.id)) activosPorMesa.set(m.id, []);
                  activosPorMesa.get(m.id)!.push(p.id);
                }
              }
            }
            let corregidas = 0;
            mesasLoaded = mesasLoaded.map((m) => {
              const activosReales = activosPorMesa.get(m.id) || [];
              const tieneActivos = activosReales.length > 0;
              // Solo corrige disponible/ocupada; respeta reservada manual
              let estadoCorregido = m.estado;
              if (m.estado !== "reservada") {
                estadoCorregido = tieneActivos ? "ocupada" : "disponible";
              }
              const idsCorregidos = m.estado === "reservada" ? m.pedidoActivoIds : activosReales;
              const cambiaEstado = estadoCorregido !== m.estado;
              const cambiaIds = JSON.stringify(idsCorregidos.slice().sort()) !== JSON.stringify(m.pedidoActivoIds.slice().sort());
              if (cambiaEstado || cambiaIds) {
                corregidas++;
                // persiste corrección en Supabase (fire-and-forget)
                const patch: Record<string, unknown> = {};
                if (cambiaEstado) patch.estado = estadoCorregido;
                if (cambiaIds) patch.pedido_activo_ids = idsCorregidos;
                void fetch("/api/mesas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: m.id, patch }) }).catch(()=>{});
                return { ...m, estado: estadoCorregido as Mesa["estado"], pedidoActivoIds: idsCorregidos, updatedAt: new Date().toISOString() };
              }
              return m;
            });
            if (corregidas > 0) console.warn(`[Mesas] reconciliadas ${corregidas} mesas con pedidos activos`);
          }

          if (mesasLoaded) setMesas(mesasLoaded);
          if (pedidosLoaded) setPedidos(pedidosLoaded);
          if (productosRes.data) {
            // BD vacía = menú vacío (no resucitar el mock): solo si la consulta no falló
            if (!productosRes.error) setProductos(productosRes.data.map((r: unknown) => mapProducto(r as Parameters<typeof mapProducto>[0])));
          }
          if (ticketsRes.data) setTicketsCocina(ticketsRes.data.map((r: unknown) => mapTicket(r as Parameters<typeof mapTicket>[0])));
          if (facturasRes.data) setFacturas(facturasRes.data.map((r: unknown) => mapFactura(r as Parameters<typeof mapFactura>[0])));
          // Categorías: solo si la tabla existe y trae filas; si no, quedan las de por defecto
          if (categoriasRes.data && categoriasRes.data.length > 0 && !categoriasRes.error) {
            setCategorias(categoriasRes.data.map((r: unknown) => (r as { id: string }).id));
          }
          iniciarTiempoReal(sb);
        } catch (e) {
          console.error("[Supabase] load error, fallback localStorage:", e);
          fallbackLocal();
          iniciarStorage();
        }
      } else {
        fallbackLocal();
        iniciarStorage();
      }
      setHydrated(true);
    }
    function fallbackLocal() {
      try {
        const sp = localStorage.getItem(STORAGE_PRODUCTOS);
        const sd = localStorage.getItem(STORAGE_PEDIDOS);
        const sm = localStorage.getItem(STORAGE_MESAS);
        const st = localStorage.getItem(STORAGE_TICKETS);
        const sf = localStorage.getItem(STORAGE_FACTURAS);
        const sc = localStorage.getItem(STORAGE_CATEGORIAS);
        if (sp) setProductos(JSON.parse(sp));
        if (sd) setPedidos((JSON.parse(sd) as Pedido[]).map((p) => ({ ...p, estado: normalizarEstadoPedido(p.estado) }))); // pedidos viejos con estados de preparación -> pendiente
        if (sm) setMesas(JSON.parse(sm));
        if (st) setTicketsCocina(JSON.parse(st));
        if (sf) setFacturas(JSON.parse(sf));
        if (sc) { try { const arr = JSON.parse(sc); if (Array.isArray(arr) && arr.length) setCategorias(arr); } catch {} }
      } catch {}
    }

    // --- Tiempo real: al cambiar cualquier pedido/producto/mesa en la BD, esta
    // pantalla se actualiza sola (Realtime de Supabase) + refresco de respaldo
    // cada 10s por si Realtime no está habilitado en el proyecto.
    let canal: ReturnType<NonNullable<ReturnType<typeof getSupabase>>["channel"]> | null = null;
    let intervalo: ReturnType<typeof setInterval> | null = null;
    let timerRefresco: ReturnType<typeof setTimeout> | null = null;
    const ultimas = new Map<string, string>();
    const distinto = (clave: string, data: unknown) => {
      const s = JSON.stringify(data);
      if (ultimas.get(clave) === s) return false;
      ultimas.set(clave, s);
      return true;
    };
    async function refrescar() {
      const sb = getSupabase();
      if (!sb || cancelled) return;
      try {
        const [mesasRes, productosRes, pedidosRes, ticketsRes, facturasRes, categoriasRes] = await Promise.all([
          sb.from("mesas").select("*").order("numero", { ascending: true }),
          sb.from("productos").select("*").order("created_at", { ascending: false }),
          sb.from("pedidos").select("*").order("created_at", { ascending: false }),
          sb.from("tickets_cocina").select("*").order("created_at", { ascending: false }),
          sb.from("facturas").select("*").order("created_at", { ascending: false }),
          sb.from("categorias").select("*").order("orden", { ascending: true }),
        ]);
        if (cancelled) return;
        if (pedidosRes.data && !pedidosRes.error) { const m = pedidosRes.data.map((r: unknown) => mapPedido(r as Parameters<typeof mapPedido>[0])); if (distinto("pedidos", m)) setPedidos(m); }
        if (productosRes.data && !productosRes.error) { const m = productosRes.data.map((r: unknown) => mapProducto(r as Parameters<typeof mapProducto>[0])); if (distinto("productos", m)) setProductos(m); }
        if (ticketsRes.data && !ticketsRes.error) { const m = ticketsRes.data.map((r: unknown) => mapTicket(r as Parameters<typeof mapTicket>[0])); if (distinto("tickets", m)) setTicketsCocina(m); }
        if (facturasRes.data && !facturasRes.error) { const m = facturasRes.data.map((r: unknown) => mapFactura(r as Parameters<typeof mapFactura>[0])); if (distinto("facturas", m)) setFacturas(m); }
        if (mesasRes.data && mesasRes.data.length > 0 && !mesasRes.error) { const m = mesasRes.data.map((r: unknown) => mapMesa(r as Parameters<typeof mapMesa>[0])); if (distinto("mesas", m)) setMesas(m); }
        if (categoriasRes.data && categoriasRes.data.length > 0 && !categoriasRes.error) { const m = categoriasRes.data.map((r: unknown) => (r as { id: string }).id); if (distinto("categorias", m)) setCategorias(m); }
      } catch {}
    }
    const programarRefresco = () => {
      if (timerRefresco) clearTimeout(timerRefresco);
      timerRefresco = setTimeout(() => { void refrescar(); }, 250);
    };
    function iniciarTiempoReal(sb: NonNullable<ReturnType<typeof getSupabase>>) {
      try {
        canal = sb.channel("gigi-tiempo-real")
          .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, programarRefresco)
          .on("postgres_changes", { event: "*", schema: "public", table: "productos" }, programarRefresco)
          .on("postgres_changes", { event: "*", schema: "public", table: "mesas" }, programarRefresco)
          .on("postgres_changes", { event: "*", schema: "public", table: "tickets_cocina" }, programarRefresco)
          .on("postgres_changes", { event: "*", schema: "public", table: "facturas" }, programarRefresco)
          .on("postgres_changes", { event: "*", schema: "public", table: "categorias" }, programarRefresco)
          .subscribe((status) => {
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") console.warn("[Realtime] canal no disponible, queda el refresco cada 10s:", status);
          });
      } catch (e) {
        console.warn("[Realtime] no se pudo suscribir, queda el refresco cada 10s:", e);
      }
      intervalo = setInterval(() => { void refrescar(); }, 10000);
    }
    // Sin Supabase (fallback local): otra pestaña que cambia datos se refleja vía evento storage.
    const alCambiarStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith("gigi_")) fallbackLocal();
    };
    function iniciarStorage() {
      window.addEventListener("storage", alCambiarStorage);
    }

    load();
    return () => {
      cancelled = true;
      if (timerRefresco) clearTimeout(timerRefresco);
      if (intervalo) clearInterval(intervalo);
      window.removeEventListener("storage", alCambiarStorage);
      const sb = getSupabase();
      if (sb && canal) void sb.removeChannel(canal);
    };
  }, []);

  // Persist to localStorage siempre (offline cache), y Supabase ya está en cada mutación
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_PRODUCTOS, JSON.stringify(productos));
  }, [productos, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_PEDIDOS, JSON.stringify(pedidos));
  }, [pedidos, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_MESAS, JSON.stringify(mesas));
  }, [mesas, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_TICKETS, JSON.stringify(ticketsCocina));
  }, [ticketsCocina, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_FACTURAS, JSON.stringify(facturas));
  }, [facturas, hydrated]);
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_CATEGORIAS, JSON.stringify(categorias));
  }, [categorias, hydrated]);

  const addCategoria = async (nombre: string) => {
    const id = slugCategoria(nombre);
    if (!id) { mostrarToast("error", "Escribe un nombre de categoría válido"); return { ok: false, error: "Nombre inválido" }; }
    if (categorias.includes(id)) { mostrarToast("error", `La categoría "${nombre}" ya existe`); return { ok: false, error: "Ya existe" }; }
    const display = nombre.trim();
    setCategorias((prev) => [...prev, id]);
    const r = await conCarga("Creando categoría...", () => apiMut("/api/categorias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, nombre: display, orden: categorias.length + 1 }),
    }));
    if (!r.ok) {
      setCategorias((prev) => prev.filter((c) => c !== id));
      mostrarToast("error", `No se creó la categoría: ${r.error}. Si la tabla aún no existe, corre el SQL de categorias en Supabase.`);
      return { ok: false, error: r.error };
    }
    mostrarToast("ok", `Categoría "${display}" creada`);
    return { ok: true };
  };
  const deleteCategoria = async (id: CategoriaProducto) => {
    if (id === "otros") { mostrarToast("error", "La categoría Otros no se puede eliminar"); return { ok: false, error: "Protegida" }; }
    const enUso = productos.filter((p) => p.categoria === id).length;
    if (enUso > 0) { mostrarToast("error", `No se puede eliminar: ${enUso} producto(s) usan "${id}". Cámbialos de categoría primero.`); return { ok: false, error: "En uso" }; }
    const idx = categorias.indexOf(id);
    setCategorias((prev) => prev.filter((c) => c !== id));
    const r = await conCarga("Eliminando categoría...", () => apiMut(`/api/categorias?id=${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (!r.ok) {
      setCategorias((prev) => { const n = [...prev]; n.splice(Math.min(idx, n.length), 0, id); return n; });
      mostrarToast("error", `No se eliminó la categoría: ${r.error}`);
      return { ok: false, error: r.error };
    }
    mostrarToast("ok", "Categoría eliminada");
    return { ok: true };
  };

  const addProducto = async (p: Producto) => {
    setProductos((prev) => [p, ...prev]);
    const r = await conCarga("Guardando producto...", () => apiMut("/api/productos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }));
    if (!r.ok) {
      setProductos((prev) => prev.filter((x) => x.id !== p.id));
      mostrarToast("error", `No se guardó el producto: ${r.error}`);
      return { ok: false, error: r.error };
    }
    return { ok: true };
  };
  const updateProducto = async (id: string, data: Partial<Producto>) => {
    const patch: Record<string, unknown> = {};
    if (data.nombre !== undefined) patch.nombre = data.nombre;
    if (data.descripcion !== undefined) patch.descripcion = data.descripcion;
    if (data.precio !== undefined) patch.precio = data.precio;
    if (data.categoria !== undefined) patch.categoria = data.categoria;
    if (data.imagen !== undefined) patch.imagen = data.imagen;
    if (data.disponible !== undefined) patch.disponible = data.disponible;
    const anterior = productos.find((p) => p.id === id);
    setProductos((prev) => prev.map((p) => (p.id === id ? { ...p, ...data } : p)));
    if (Object.keys(patch).length) {
      const r = await conCarga("Guardando producto...", () => apiMut("/api/productos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, patch }),
      }));
      if (!r.ok) {
        if (anterior) setProductos((prev) => prev.map((p) => (p.id === id ? anterior : p)));
        mostrarToast("error", `No se guardó el producto: ${r.error}`);
        return { ok: false, error: r.error };
      }
    }
    return { ok: true };
  };
  const deleteProducto = async (id: string) => {
    const idx = productos.findIndex((p) => p.id === id);
    const eliminado = idx >= 0 ? productos[idx] : null;
    setProductos((prev) => prev.filter((p) => p.id !== id)); // se ve eliminado de inmediato
    const r = await conCarga("Eliminando producto...", () => apiMut(`/api/productos?id=${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (!r.ok) {
      if (eliminado) setProductos((prev) => { const n = [...prev]; n.splice(Math.min(idx, n.length), 0, eliminado); return n; });
      mostrarToast("error", `No se eliminó el producto: ${r.error}`);
      return { ok: false, error: r.error };
    }
    mostrarToast("ok", "Producto eliminado");
    return { ok: true };
  };

  // Crea pedido + ticket + ocupa mesa en el servidor (totales calculados allá).
  const crearPedido = async (input: {
    mesa: string;
    items: DetallePedido[];
    notas: string;
    creadoPor: string;
    esQr: boolean;
  }): Promise<{ ok: true; pedidoId: string } | { ok: false; error: string }> => {
    const r = await conCarga("Creando pedido...", () => apiMut<{ pedido: Pedido; ticket: TicketCocina | null }>("/api/pedidos/crear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }));
    if (!r.ok) {
      mostrarToast("error", `No se pudo crear el pedido: ${r.error}`);
      console.error("[API] crearPedido:", r.error);
      return r;
    }
    setPedidos((prev) => [r.data.pedido, ...prev]);
    if (r.data.ticket) setTicketsCocina((prev) => [r.data.ticket as TicketCocina, ...prev]);
    setMesas((prev) =>
      prev.map((m) =>
        m.numero === r.data.pedido.mesa
          ? { ...m, estado: "ocupada" as const, pedidoActivoIds: [...m.pedidoActivoIds, r.data.pedido.id], updatedAt: new Date().toISOString() }
          : m
      )
    );
    return { ok: true, pedidoId: r.data.pedido.id };
  };

  // Cambia estado con validación en servidor. Si pide factura, el servidor la
  // genera en el cobro final (efectivo) y la devuelve.
  const avanzarPedido = async (
    id: string,
    opts: { estado: EstadoPedido; medioPago?: MedioPago; notaRef?: string; crearFactura?: boolean }
  ): Promise<{ ok: true; factura?: Factura } | { ok: false; error: string }> => {
    const r = await conCarga(opts.estado === "pagado" ? "Cobrando pedido..." : "Actualizando pedido...", () => apiMut<{ pedido: Pedido; factura: Factura | null }>("/api/pedidos/estado", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...opts }),
    }));
    if (!r.ok) {
      mostrarToast("error", `No se pudo actualizar el pedido: ${r.error}`);
      console.error("[API] avanzarPedido:", r.error);
      return r;
    }
    setPedidos((prev) => prev.map((p) => (p.id === id ? r.data.pedido : p)));
    if (r.data.factura) setFacturas((prev) => [r.data.factura as Factura, ...prev]);
    if (["pagado", "cancelado"].includes(r.data.pedido.estado) && r.data.pedido.mesaId) {
      const mesaId = r.data.pedido.mesaId;
      const pid = r.data.pedido.id;
      setMesas((prev) =>
        prev.map((m) => {
          if (m.id !== mesaId) return m;
          const restantes = m.pedidoActivoIds.filter((x) => x !== pid);
          return {
            ...m,
            pedidoActivoIds: restantes,
            estado: restantes.length === 0 ? ("disponible" as const) : m.estado,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    }
    return { ok: true, factura: r.data.factura ?? undefined };
  };
  const deletePedido = async (id: string) => {
    const idx = pedidos.findIndex((p) => p.id === id);
    const eliminado = idx >= 0 ? pedidos[idx] : null;
    setPedidos((prev) => prev.filter((p) => p.id !== id));
    const r = await conCarga("Eliminando pedido...", () => apiMut(`/api/pedidos/estado?id=${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (!r.ok) {
      if (eliminado) setPedidos((prev) => { const n = [...prev]; n.splice(Math.min(idx, n.length), 0, eliminado); return n; });
      mostrarToast("error", `No se eliminó el pedido: ${r.error}`);
      return { ok: false, error: r.error };
    }
    mostrarToast("ok", "Pedido eliminado");
    return { ok: true };
  };

  const addMesa = async (m: Mesa) => {
    setMesas((prev) => [...prev, m]);
    const r = await conCarga("Guardando mesa...", () => apiMut("/api/mesas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, numero: m.numero, estado: m.estado, capacidad: m.capacidad }),
    }));
    if (!r.ok) {
      setMesas((prev) => prev.filter((x) => x.id !== m.id));
      mostrarToast("error", `No se guardó la mesa: ${r.error}`);
      return { ok: false, error: r.error };
    }
    return { ok: true };
  };
  const updateMesa = async (id: string, data: Partial<Mesa>) => {
    const patch: Record<string, unknown> = {};
    if (data.numero !== undefined) patch.numero = data.numero;
    if (data.estado !== undefined) patch.estado = data.estado;
    if (data.capacidad !== undefined) patch.capacidad = data.capacidad;
    const anteriorM = mesas.find((m) => m.id === id);
    setMesas((prev) => prev.map((m) => (m.id === id ? { ...m, ...data, updatedAt: new Date().toISOString() } : m)));
    if (Object.keys(patch).length) {
      const r = await conCarga("Guardando mesa...", () => apiMut("/api/mesas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, patch }),
      }));
      if (!r.ok) {
        if (anteriorM) setMesas((prev) => prev.map((m) => (m.id === id ? anteriorM : m)));
        mostrarToast("error", `No se guardó la mesa: ${r.error}`);
        return { ok: false, error: r.error };
      }
    }
    return { ok: true };
  };
  const deleteMesa = async (id: string) => {
    const idx = mesas.findIndex((m) => m.id === id);
    const eliminada = idx >= 0 ? mesas[idx] : null;
    setMesas((prev) => prev.filter((m) => m.id !== id));
    const r = await conCarga("Eliminando mesa...", () => apiMut(`/api/mesas?id=${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (!r.ok) {
      if (eliminada) setMesas((prev) => { const n = [...prev]; n.splice(Math.min(idx, n.length), 0, eliminada); return n; });
      mostrarToast("error", `No se eliminó la mesa: ${r.error}`);
      return { ok: false, error: r.error };
    }
    mostrarToast("ok", "Mesa eliminada");
    return { ok: true };
  };

  // Solo local: el ticket lo crea el servidor al crear el pedido.
  const addTicketCocina = (t: TicketCocina) => {
    setTicketsCocina((prev) => [t, ...prev]);
  };
  const updateTicketCocina = (id: string, data: Partial<TicketCocina>) => {
    setTicketsCocina((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
    const patch: Record<string, unknown> = {};
    if (data.impresoEn !== undefined) patch.impresoEn = data.impresoEn;
    if (data.reimpresiones !== undefined) patch.reimpresiones = data.reimpresiones;
    if (Object.keys(patch).length) {
      void apiMut("/api/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      }).then((r) => {
        if (!r.ok) console.error("[API] updateTicketCocina:", r.error);
      });
    }
  };

  const resetMock = () => {
    setProductos(PRODUCTOS_MOCK);
    setPedidos(PEDIDOS_MOCK);
    setMesas(MESAS_MOCK);
    setTicketsCocina([]);
    setFacturas([]);
    localStorage.removeItem(STORAGE_PRODUCTOS);
    localStorage.removeItem(STORAGE_PEDIDOS);
    localStorage.removeItem(STORAGE_MESAS);
    localStorage.removeItem(STORAGE_TICKETS);
    localStorage.removeItem(STORAGE_FACTURAS);
    setCategorias(CATEGORIAS_DEFAULT);
    localStorage.removeItem(STORAGE_CATEGORIAS);
  };

  return (
    <StoreContext.Provider
      value={{
        productos,
        categorias,
        addCategoria,
        deleteCategoria,
        pedidos,
        mesas,
        ticketsCocina,
        facturas,
        hydrated,
        supabaseEnabled: isSupabaseConfigured,
        addProducto,
        updateProducto,
        deleteProducto,
        crearPedido,
        avanzarPedido,
        deletePedido,
        addMesa,
        updateMesa,
        deleteMesa,
        addTicketCocina,
        updateTicketCocina,
        resetMock,
        cargando: numCargas > 0,
        textoCarga: numCargas > 0 ? textoCarga : null,
        conCarga,
      }}
    >
      {children}
      {(numCargas > 0 || !hydrated) && (
        <div className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4" role="status" aria-live="polite" aria-label={numCargas > 0 ? (textoCarga ?? "Procesando") : "Cargando datos"}>
          <div className="bg-white rounded-2xl shadow-2xl px-6 py-5 flex items-center gap-3 max-w-[90vw]">
            <span className="h-7 w-7 shrink-0 rounded-full border-[3px] border-zinc-200 border-t-[#FF6B00] animate-spin" aria-hidden />
            <p className="font-bold text-sm tracking-tight">{numCargas > 0 ? (textoCarga ?? "Procesando...") : "Cargando datos..."}</p>
          </div>
        </div>
      )}
      {toast && (
        <div role={toast.tipo === "error" ? "alert" : "status"} className={`fixed bottom-4 inset-x-0 z-[80] flex justify-center px-4 pointer-events-none`}>
          <p className={`max-w-md w-full text-center text-sm font-bold rounded-full px-4 py-2.5 shadow-2xl ${toast.tipo === "error" ? "bg-red-600 text-white" : "bg-black text-white"}`}>{toast.msg}</p>
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function calcTotal(items: DetallePedido[]) {
  return items.reduce((acc, i) => acc + i.subtotal, 0);
}
