"use client";
import { useState, useMemo } from "react";
import { useStore, calcTotal } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { formatCOP, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Label, Select } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { DetallePedido, EstadoPedido, ESTADOS_COLOR, ESTADOS_LABEL, Pedido, Producto, resumenBebidas, requiereBebida } from "@/types";
import { ComboBebidasModal, opcionesBebidas } from "@/components/combo-bebidas-modal";
import { ConfirmModal, AlertModal } from "@/components/ui/modal";
import { TicketCocinaPrint } from "@/components/print/ticket-cocina";
import { printElement, usePaperSize } from "@/lib/print";
import { PaperSizeSelector } from "@/components/print/paper-selector";
import { normalizarWhatsApp } from "@/lib/whatsapp";

export default function PedidosPage() {
  const { productos, pedidos, mesas, crearPedido, avanzarPedido, deletePedido, ticketsCocina, updateTicketCocina } = useStore();
  const { user } = useAuth();
  const [mesa, setMesa] = useState("1");
  const [tipoPedido, setTipoPedido] = useState<"mesa" | "whatsapp">("mesa");
  const [nombreLlevar, setNombreLlevar] = useState("");
  const [telLlevar, setTelLlevar] = useState("");
  const [dirLlevar, setDirLlevar] = useState("");
  const [ultimoWa, setUltimoWa] = useState<string | null>(null);
  const [notas, setNotas] = useState("");
  const [carrito, setCarrito] = useState<DetallePedido[]>([]);
  const [comboPendiente, setComboPendiente] = useState<Producto | null>(null);
  // UX: pendientes y recientes por defecto para todos
  const [filtroEstado, setFiltroEstado] = useState<string>("pendiente");
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [query, setQuery] = useState("");
  const [confirmPedido, setConfirmPedido] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creando, setCreando] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [paper, setPaper] = usePaperSize();
  const [devolverPedido, setDevolverPedido] = useState<Pedido | null>(null);
  const [devolverObs, setDevolverObs] = useState("");
  const [devolverSel, setDevolverSel] = useState<Set<string>>(new Set());
  const [catMenu, setCatMenu] = useState<string>("todas");

  const categorias = useMemo(() => Array.from(new Set(productos.map((p) => p.categoria))), [productos]);
  const productosFiltrados = useMemo(() => {
    const disp = productos.filter((p) => p.disponible);
    if (catMenu === "todas") return disp;
    return disp.filter((p) => p.categoria === catMenu);
  }, [productos, catMenu]);

  const agregarLinea = (p: Producto, bebidas?: string[]) => {
    const sig = (arr?: string[]) => [...(arr ?? [])].sort().join("|");
    setCarrito((prev) => {
      const idx = prev.findIndex((i) => i.productoId === p.id && sig(i.bebidas) === sig(bebidas));
      if (idx >= 0) {
        const n = [...prev];
        const it = n[idx];
        n[idx] = { ...it, cantidad: it.cantidad + 1, subtotal: (it.cantidad + 1) * it.precio };
        return n;
      }
      return [...prev, { id: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, productoId: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, subtotal: p.precio, ...(bebidas ? { bebidas } : {}) }];
    });
  };
  const addToCart = (productoId: string) => {
    const p = productos.find((x) => x.id === productoId);
    if (!p || !p.disponible) return;
    if (requiereBebida(p.categoria)) { setComboPendiente(p); return; } // primero escoge la bebida
    agregarLinea(p);
  };
  const updateQty = (id: string, cantidad: number) => {
    setCarrito((prev) => (cantidad <= 0 ? prev.filter((i) => (i.id ?? i.productoId) !== id) : prev.map((i) => ((i.id ?? i.productoId) === id ? { ...i, cantidad, subtotal: cantidad * i.precio } : i))));
  };

  const handleCrear = async () => {
    if (creando) return;
    if (carrito.length === 0) { setAlertMsg("Agrega al menos 1 producto"); return; }
    setUltimoWa(null);
    if (tipoPedido === "mesa") {
      if (!mesa) { setAlertMsg("Selecciona una mesa"); return; }
      setCreando(true);
      const r = await crearPedido({ mesa, items: carrito, notas, creadoPor: user?.id || "u2", esQr: false });
      setCreando(false);
      if (!r.ok) { setAlertMsg(r.error); return; }
      setCarrito([]);
      setMesa("1");
      setNotas("");
      setShowCreate(false);
      return;
    }
    // Para llevar / WhatsApp: se guarda en cocina como LLEVAR con datos del cliente
    if (!nombreLlevar.trim()) { setAlertMsg("Escribe el nombre del cliente para el pedido por WhatsApp"); return; }
    if (!telLlevar.trim()) { setAlertMsg("Escribe el teléfono del cliente para avisarle por WhatsApp"); return; }
    const notaLlevar = `PARA LLEVAR · ${nombreLlevar.trim()} · Tel ${telLlevar.trim()}${dirLlevar.trim() ? ` · Dir ${dirLlevar.trim()}` : ""}${notas.trim() ? ` · ${notas.trim()}` : ""}`;
    setCreando(true);
    const r = await crearPedido({ mesa: "LLEVAR", items: carrito, notas: notaLlevar, creadoPor: user?.id || "u2", esQr: false });
    setCreando(false);
    if (!r.ok) { setAlertMsg(r.error); return; }
    const lineas = carrito.map((i) => `- ${i.cantidad}x ${i.nombre} (${formatCOP(i.subtotal)})`);
    const msg = [
      `Hola ${nombreLlevar.trim()}, soy Gigi Papas. Tu pedido ${r.pedidoId} quedó registrado:`,
      "",
      ...lineas,
      "",
      `Total: ${formatCOP(calcTotal(carrito))}`,
      "Te avisamos por aquí cuando esté listo.",
    ].join("\n");
    setUltimoWa(`https://wa.me/${normalizarWhatsApp(telLlevar)}?text=${encodeURIComponent(msg)}`);
    setCarrito([]);
    setNotas("");
    setNombreLlevar("");
    setTelLlevar("");
    setDirLlevar("");
    // Se deja el modal abierto mostrando el botón para avisar al cliente
  };

  const handlePrintCocina = async (pedidoId: string) => {
    const pedido = pedidos.find((x) => x.id === pedidoId);
    const ticket = ticketsCocina.find((tk) => tk.pedidoId === pedidoId) || (pedido?.ticketCocinaId ? ticketsCocina.find((tk) => tk.id === pedido.ticketCocinaId) : undefined) || ticketsCocina.find((tk) => tk.id === pedidoId);
    if (!ticket) { setAlertMsg("Aún no hay ticket de cocina para este pedido. Se genera al crear el pedido."); return; }
    printElement(`print-cocina-${ticket.id}`, paper);
    updateTicketCocina(ticket.id, { impresoEn: new Date().toISOString(), reimpresiones: ticket.impresoEn ? ticket.reimpresiones + 1 : 0 });
    // Imprimir NO cambia el estado: cocina y caja ya ven el pedido pendiente.
  };

  // --- Selección múltiple: seleccionar todos (visibles) y acción en lote ---
  const toggleUno = (id: string) =>
    setSeleccion((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ticketsDeSeleccion = (ids: Set<string>) =>
    Array.from(ids).map((id) => {
      const ped = pedidos.find((x) => x.id === id);
      return ticketsCocina.find((tk) => tk.pedidoId === id) || (ped?.ticketCocinaId ? ticketsCocina.find((tk) => tk.id === ped.ticketCocinaId) : undefined);
    }).filter((tk): tk is NonNullable<typeof tk> => Boolean(tk));
  const handlePrintEnLote = () => {
    const tks = ticketsDeSeleccion(seleccion);
    if (tks.length === 0) { setAlertMsg("Los pedidos seleccionados aún no tienen ticket de cocina."); return; }
    tks.forEach((tk) => updateTicketCocina(tk.id, { impresoEn: new Date().toISOString(), reimpresiones: tk.impresoEn ? tk.reimpresiones + 1 : 0 }));
    setTimeout(() => printElement("print-cocina-seleccion", paper), 150);
  };
  const handleDeleteEnLote = async () => {
    for (const id of Array.from(seleccion)) await deletePedido(id);
    setSeleccion(new Set());
  };

  const pedidosFiltrados = useMemo(() => {
    let list = pedidos.filter((p) => {
      if (soloPendientes && p.estado !== "pendiente") return false;
      const matchEstado = filtroEstado === "todos" || p.estado === filtroEstado;
      const matchQuery = query === "" || p.mesa.includes(query) || p.id.toLowerCase().includes(query.toLowerCase());
      return matchEstado && matchQuery;
    });
    list = list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    return verTodos ? list : list.slice(0, 10);
  }, [pedidos, soloPendientes, filtroEstado, query, verTodos]);

  const pendientesCount = pedidos.filter((p) => p.estado === "pendiente").length;
  const idsVisibles = pedidosFiltrados.map((p) => p.id);
  const seleccionVisibles = idsVisibles.filter((id) => seleccion.has(id)).length;
  const todosSeleccionados = idsVisibles.length > 0 && seleccionVisibles === idsVisibles.length;
  const seleccionExistente = pedidos.filter((p) => seleccion.has(p.id)); // ids que ya no existen se ignoran
  const ticketsSeleccionados = ticketsDeSeleccion(new Set(seleccionExistente.map((p) => p.id)));
  const toggleTodos = () =>
    setSeleccion((prev) => {
      const n = new Set(prev);
      if (todosSeleccionados) idsVisibles.forEach((id) => n.delete(id));
      else idsVisibles.forEach((id) => n.add(id));
      return n;
    });
  const totalCarrito = calcTotal(carrito);

  return (
    <div className="flex flex-col gap-3 pb-4">
      {/* Header compacto: un solo CTA - responsive */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-black tracking-tight">Pedidos</h1>
          <span className="text-xs bg-zinc-900 text-white px-2.5 py-1 rounded-full tabular-nums">{pedidosFiltrados.length} recientes</span>
          {pendientesCount > 0 && <span className="text-xs bg-[#FF6B00] text-white px-2.5 py-1 rounded-full tabular-nums">{pendientesCount} pendientes</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PaperSizeSelector value={paper} onChange={setPaper} />
          <Input placeholder="Mesa o ID" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full sm:w-32 h-9" />
          <Button onClick={() => setShowCreate(true)} className="bg-[#FF6B00] hover:bg-[#E55F00] w-full sm:w-auto">+ Nuevo pedido</Button>
        </div>
      </div>

      {/* Filtros minimalistas - scroll horizontal en mobile */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
        <label className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer select-none ${soloPendientes ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white hover:bg-zinc-50"}`}>
          <input type="checkbox" checked={soloPendientes} onChange={(e) => { setSoloPendientes(e.target.checked); setFiltroEstado(e.target.checked ? "pendiente" : "todos"); setVerTodos(false); }} className="accent-[#FF6B00]" />
          Solo pendientes
        </label>
        <label className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer select-none ${todosSeleccionados ? "bg-black text-white border-black" : "bg-white hover:bg-zinc-50"}`}>
          <input
            type="checkbox"
            checked={todosSeleccionados}
            ref={(el) => { if (el) el.indeterminate = !todosSeleccionados && seleccionVisibles > 0; }}
            onChange={toggleTodos}
            className="accent-[#FF6B00] h-4 w-4"
            aria-label="Seleccionar todos los pedidos visibles"
          />
          Seleccionar todos{idsVisibles.length > 0 ? ` (${seleccionVisibles}/${idsVisibles.length})` : ""}
        </label>
        <div className="flex items-center gap-1 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none snap-x">
          {["todos","pendiente","pagado","cancelado"].map((est) => (
            <button key={est} onClick={() => { setFiltroEstado(est); setSoloPendientes(est==="pendiente"); setVerTodos(false); }} className={`snap-start shrink-0 whitespace-nowrap px-3 py-2 rounded-full text-xs font-bold border min-h-[36px] capitalize ${filtroEstado===est ? "bg-black text-white border-black" : "bg-white hover:bg-zinc-50"}`}>{est==="todos" ? "Todos" : ESTADOS_LABEL[est as EstadoPedido]}</button>
          ))}
        </div>
      </div>

      {seleccionExistente.length > 0 && (
        <div className="sticky top-2 z-20 bg-black text-white rounded-2xl px-3 py-2.5 flex flex-wrap items-center gap-2 shadow-lg" role="toolbar" aria-label="Acciones para pedidos seleccionados">
          <span className="text-sm font-black tabular-nums">{seleccionExistente.length} seleccionado{seleccionExistente.length !== 1 ? "s" : ""}</span>
          <Button size="sm" variant="secondary" className="h-9 text-xs font-bold" onClick={handlePrintEnLote}>
            Imprimir cocina ({ticketsSeleccionados.length})
          </Button>
          <Button size="sm" className="h-9 text-xs font-bold bg-red-600 hover:bg-red-700 text-white" onClick={() => setConfirmBulk(true)}>
            Eliminar ({seleccionExistente.length})
          </Button>
          <Button size="sm" variant="ghost" className="h-9 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10" onClick={() => setSeleccion(new Set())}>
            Limpiar
          </Button>
        </div>
      )}

      {/* Lista - sin altura fija, fluye natural en mobile */}
      <Card className="flex flex-col overflow-hidden">
        <CardContent className="p-2 space-y-2">
          {pedidosFiltrados.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm text-zinc-500">Sin pedidos pendientes recientes</p>
              <Button size="sm" className="mt-3" onClick={() => setShowCreate(true)}>Crear tu primer pedido</Button>
            </div>
          ) : (
            pedidosFiltrados.map((p) => (
              <div key={p.id} className={`flex flex-col gap-2 border rounded-xl p-3 transition ${seleccion.has(p.id) ? "border-[#FF6B00] bg-orange-50/60" : "hover:bg-zinc-50"}`}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center shrink-0 cursor-pointer" aria-label={`Seleccionar pedido ${p.id}`}>
                    <input type="checkbox" checked={seleccion.has(p.id)} onChange={() => toggleUno(p.id)} className="h-5 w-5 accent-[#FF6B00] cursor-pointer" />
                  </label>
                  <p className="font-black text-sm">{p.id}</p>
                  <Badge className={`${ESTADOS_COLOR[p.estado]} text-[11px]`}>{ESTADOS_LABEL[p.estado]}</Badge>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${p.mesa === "LLEVAR" ? "bg-[#25D366] text-white" : "bg-zinc-900 text-white"}`}>{p.mesa === "LLEVAR" ? "Para llevar" : `Mesa ${p.mesa}`}</span>
                  <span className="text-xs font-bold text-[#FF6B00]">{formatCOP(p.total)}</span>
                  {p.esQr && <span className="text-[10px] bg-purple-100 border border-purple-200 text-purple-700 px-1.5 py-0.5 rounded-full font-bold">QR</span>}
                </div>
                <p className="text-xs text-zinc-600 line-clamp-2">{p.items.map((i) => `${i.cantidad}× ${i.nombre}${i.bebidas && i.bebidas.length > 0 ? ` (Bebidas: ${resumenBebidas(i)})` : ""}`).join(" · ")}</p>
                <p className="text-[11px] text-zinc-400 truncate">{formatDate(p.createdAt)} · {p.notas || "sin notas"}</p>
                <div className="flex flex-wrap gap-1.5">
                  {p.estado === "pendiente" && (
                    <Button size="sm" variant="outline" className="h-8 text-xs border-amber-200 bg-amber-50 hover:bg-amber-100 flex-1 sm:flex-none" onClick={() => { setDevolverPedido(p); setDevolverObs(""); setDevolverSel(new Set(p.items.map((i)=>i.productoId))); }}>Devolver</Button>
                  )}
                  <Button size="sm" variant="outline" className="h-8 text-xs flex-1 sm:flex-none" onClick={() => handlePrintCocina(p.id)}>Imprimir cocina</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-xs text-red-600 flex-1 sm:flex-none" onClick={() => setConfirmPedido(p.id)}>Eliminar</Button>
                </div>
              </div>
            ))
          )}
          {pedidosFiltrados.length > 0 && !verTodos && pedidos.length > 10 && (
            <button onClick={() => setVerTodos(true)} className="w-full text-xs font-bold text-zinc-500 hover:text-black py-2">Ver todos ({pedidos.length})</button>
          )}
        </CardContent>
      </Card>

      {/* Modal único para crear pedido: evita mostrar todo el menú en la pantalla principal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowCreate(false)} aria-hidden />
          <div className="relative w-full max-w-[96vw] sm:max-w-5xl max-h-[88vh] sm:max-h-[90vh] bg-white rounded-2xl shadow-2xl border flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b shrink-0">
              <div>
                <p className="font-black text-lg leading-none">Nuevo pedido</p>
                <p className="text-xs text-zinc-500">Elige mesa, toca productos y crea — todo aquí</p>
              </div>
              <button onClick={() => setShowCreate(false)} className="h-8 w-8 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center">×</button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[1.5fr_0.9fr] gap-0 overflow-hidden">
              {/* Menú dentro del modal */}
              <div className="flex-1 min-h-0 flex flex-col lg:border-b-0 lg:border-r">
                <div className="p-3 flex gap-2 overflow-x-auto shrink-0 border-b bg-zinc-50">
                  <button onClick={() => setCatMenu("todas")} className={`whitespace-nowrap px-3 py-2 rounded-full text-xs font-bold border min-h-[36px] ${catMenu==="todas" ? "bg-black text-white border-black" : "bg-white"}`}>Todas</button>
                  {categorias.map((cat) => (
                    <button key={cat} onClick={() => setCatMenu(cat)} className={`whitespace-nowrap px-3 py-2 rounded-full text-xs font-bold border min-h-[36px] capitalize ${catMenu===cat ? "bg-black text-white border-black" : "bg-white"}`}>{cat}</button>
                  ))}
                  <span className="ml-auto text-xs bg-white border px-2 py-1 rounded-full tabular-nums shrink-0">{productosFiltrados.length} disponibles</span>
                </div>
                <div className="scroll-visible flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3 grid grid-cols-2 gap-2 sm:gap-3 content-start auto-rows-min">
                  {productosFiltrados.map((p) => (
                    <button key={p.id} onClick={() => addToCart(p.id)} className="text-left border rounded-2xl p-2 sm:p-3 hover:border-[#FF6B00] hover:bg-orange-50 active:scale-[0.99] transition flex flex-col gap-2 w-full min-w-0 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.imagen} alt={p.nombre} className="w-full h-20 sm:h-24 rounded-xl object-cover shrink-0" />
                      <div className="flex-1 min-w-0 w-full flex flex-col">
                        <p className="font-bold text-sm leading-tight break-words line-clamp-2">{p.nombre}</p>
                        <p className="text-[11px] sm:text-xs text-zinc-600 break-words whitespace-normal leading-relaxed mt-0.5">{p.descripcion}</p>
                        <div className="flex items-end justify-between gap-2 mt-auto pt-2">
                          <p className="font-black text-[#FF6B00] text-sm sm:text-base tabular-nums leading-tight">
                            {formatCOP(p.precio)}
                            {(() => { const q = carrito.filter((c) => c.productoId === p.id).reduce((a, c) => a + c.cantidad, 0); return q > 0 ? <span className="block sm:inline-block sm:ml-1.5 mt-0.5 sm:mt-0 text-[10px] bg-[#FF6B00] text-white px-1.5 py-0.5 rounded-full font-bold tabular-nums">{q} en el pedido</span> : null; })()}
                          </p>
                          <span className="h-9 w-9 grid place-items-center rounded-full bg-[#FF6B00] text-white font-black text-lg shrink-0">+</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              {/* Carrito dentro del modal */}
              <div className="shrink-0 h-[34vh] lg:h-auto lg:max-h-none lg:min-h-0 flex flex-col p-3 sm:p-4 gap-3 overflow-y-auto overscroll-contain border-t lg:border-t-0 bg-white">
                <div className="grid grid-cols-2 gap-2 bg-zinc-100 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setTipoPedido("mesa")}
                    className={`px-3 py-2 rounded-lg text-sm font-bold ${tipoPedido === "mesa" ? "bg-black text-white" : "text-zinc-600"}`}
                  >
                    En mesa
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoPedido("whatsapp")}
                    className={`px-3 py-2 rounded-lg text-sm font-bold ${tipoPedido === "whatsapp" ? "bg-[#25D366] text-white" : "text-zinc-600"}`}
                  >
                    Por WhatsApp
                  </button>
                </div>
                {tipoPedido === "mesa" ? (
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <Label>Mesa</Label>
                      <Select value={mesa} onChange={(e) => setMesa(e.target.value)}>
                        {mesas.map((m) => <option key={m.id} value={m.numero}>Mesa {m.numero} — {m.estado}</option>)}
                      </Select>
                    </div>
                    <div className="flex flex-col justify-end">
                      <p className="text-xs text-zinc-500">Total</p>
                      <p className="font-black text-lg">{formatCOP(totalCarrito)} · {carrito.reduce((a,i)=>a+i.cantidad,0)} ítems</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <Label>Nombre del cliente *</Label>
                      <Input value={nombreLlevar} onChange={(e) => setNombreLlevar(e.target.value)} placeholder="Ej. María" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label>Teléfono (WhatsApp) *</Label>
                        <Input value={telLlevar} onChange={(e) => setTelLlevar(e.target.value.replace(/\D/g, ""))} placeholder="300..." inputMode="tel" />
                      </div>
                      <div>
                        <Label>Dirección</Label>
                        <Input value={dirLlevar} onChange={(e) => setDirLlevar(e.target.value)} placeholder="Barrio / dir" />
                      </div>
                    </div>
                    <div className="flex flex-col justify-end">
                      <p className="text-xs text-zinc-500">Total</p>
                      <p className="font-black text-lg">{formatCOP(totalCarrito)} · {carrito.reduce((a,i)=>a+i.cantidad,0)} ítems</p>
                    </div>
                  </div>
                )}
                {carrito.length === 0 ? (
                  <p className="text-sm text-zinc-400 text-center py-6 border-2 border-dashed rounded-xl">Toca un producto para agregarlo</p>
                ) : (
                  <div className="scroll-visible space-y-2 max-h-56 overflow-y-auto overscroll-contain">
                    {carrito.map((i) => (
                      <div key={i.id ?? i.productoId} className="flex justify-between items-center bg-zinc-50 rounded-lg p-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm truncate">{i.nombre}</p>
                      {i.bebidas && i.bebidas.length > 0 && <p className="text-[11px] font-bold text-[#FF6B00]">Bebidas: {resumenBebidas(i)}</p>}
                          <p className="text-xs text-zinc-500">{formatCOP(i.precio)} × {i.cantidad} = {formatCOP(i.subtotal)}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="outline" className="h-7 w-7 p-0" onClick={() => updateQty(i.id ?? i.productoId, i.cantidad - 1)}>-</Button>
                          <span className="w-6 text-center text-sm font-bold">{i.cantidad}</span>
                          <Button size="sm" variant="outline" className="h-7 w-7 p-0" onClick={() => updateQty(i.id ?? i.productoId, i.cantidad + 1)}>+</Button>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600" onClick={() => updateQty(i.id ?? i.productoId, 0)}>×</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <Label>Notas cocina</Label>
                  <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Sin cebolla, extra queso..." rows={2} />
                </div>
                <div className="bg-black text-white rounded-xl p-3 flex justify-between items-center">
                  <span className="font-bold">Total</span><span className="font-black text-[#FF6B00] text-xl">{formatCOP(totalCarrito)}</span>
                </div>
                <Button
                  size="lg"
                  className={`w-full ${tipoPedido === "whatsapp" ? "bg-[#25D366] hover:brightness-95" : "bg-[#FF6B00] hover:bg-[#E55F00]"}`}
                  onClick={handleCrear}
                  disabled={creando || carrito.length===0 || (tipoPedido === "mesa" && !mesa)}
                >
                  {creando ? "Creando pedido..." : tipoPedido === "whatsapp" ? "Crear y avisar por WhatsApp" : `Crear pedido · Mesa ${mesa || "?"}`}
                </Button>
                {ultimoWa && (
                  <a href={ultimoWa} target="_blank" rel="noopener noreferrer" className="inline-flex w-full items-center justify-center gap-2 border border-[#25D366] text-[#128C4B] bg-[#25D366]/10 px-4 py-2.5 rounded-xl font-bold text-sm">
                    Abrir chat con el cliente
                  </a>
                )}
                {carrito.length>0 && <Button variant="outline" className="w-full" onClick={()=>setCarrito([])}>Vaciar carrito</Button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {ticketsSeleccionados.length > 0 && (
        <div className="hidden">
          <div id="print-cocina-seleccion">
            {ticketsSeleccionados.map((tk, i) => (
              <div key={tk.id} style={{ pageBreakAfter: i < ticketsSeleccionados.length - 1 ? "always" : "auto", breakAfter: i < ticketsSeleccionados.length - 1 ? "page" : "auto" }}>
                <TicketCocinaPrint ticket={tk} paper={paper} id={`bulk-${tk.id}`} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="hidden">
        {ticketsCocina.map((tk) => (
          <div key={tk.id} id={`print-cocina-${tk.id}`}>
            <TicketCocinaPrint ticket={tk} paper={paper} />
          </div>
        ))}
      </div>

      {devolverPedido && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDevolverPedido(null)} aria-hidden />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border flex flex-col max-h-[85vh] overflow-hidden">
            <div className="p-4 border-b shrink-0">
              <p className="font-black text-lg leading-none">Devolver pedido {devolverPedido.id}</p>
              <p className="text-xs text-zinc-500">Mesa {devolverPedido.mesa} · {ESTADOS_LABEL[devolverPedido.estado]} → elige cómo devolver</p>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-4">
              <div>
                <p className="text-xs font-bold mb-2">Productos del pedido</p>
                <div className="space-y-1.5">
                  {devolverPedido.items.map((it) => {
                    const checked = devolverSel.has(it.productoId);
                    return (
                      <label key={it.productoId} className={`flex items-center justify-between gap-2 border rounded-xl px-3 py-2 cursor-pointer ${checked ? "bg-white border-black/10" : "bg-zinc-50 border-dashed opacity-60"}`}>
                        <div className="flex items-center gap-2">
                          <input type="checkbox" checked={checked} onChange={(e)=>{ const n=new Set(devolverSel); if(e.target.checked) n.add(it.productoId); else n.delete(it.productoId); setDevolverSel(n); }} className="accent-[#FF6B00]" />
                          <span className="text-sm font-medium">{it.cantidad}× {it.nombre}</span>
                        </div>
                        <span className="text-xs font-bold">{formatCOP(it.subtotal)}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-500 mt-2">Desmarca los productos que NO se devuelven. Si dejas todos marcados, se devuelve con todos los productos que están.</p>
              </div>
              <div>
                <Label>Observaciones (opcional)</Label>
                <Textarea value={devolverObs} onChange={(e)=>setDevolverObs(e.target.value)} placeholder="Ej: Sin cebolla, llegó frío, cliente se fue..." rows={3} />
                <p className="text-[11px] text-zinc-500 mt-1">Se agregará a las notas del pedido.</p>
              </div>
            </div>
            <div className="p-4 border-t flex gap-2 shrink-0">
              <Button variant="outline" className="flex-1" onClick={() => setDevolverPedido(null)}>Cancelar</Button>
              <Button
                className="flex-1 bg-amber-500 hover:bg-amber-600 text-white"
                onClick={async ()=>{
                  if (devolverSel.size===0) { setAlertMsg("Selecciona al menos un producto para devolver"); return; }
                  const prodNombres = devolverPedido.items.filter((i)=>devolverSel.has(i.productoId)).map((i)=>`${i.cantidad}× ${i.nombre}`).join(", ");
                  const baseObs = devolverObs.trim();
                  const nota = ` [Devolución: ${prodNombres}${baseObs ? ` | Obs: ${baseObs}` : ""}]`;
                  const target: EstadoPedido = "pendiente"; // sigue pendiente: cocina/caja lo siguen viendo
                  const r = await avanzarPedido(devolverPedido.id, { estado: target, notaRef: nota });
                  if (!r.ok) { setAlertMsg(r.error); return; }
                  setDevolverPedido(null);
                }}
              >Devolver con {devolverSel.size===devolverPedido.items.length ? "productos actuales" : `${devolverSel.size} prod.`}{devolverObs.trim() ? " + obs." : ""}</Button>
            </div>
          </div>
        </div>
      )}

      <ComboBebidasModal
        producto={comboPendiente}
        opciones={opcionesBebidas(productos)}
        onClose={() => setComboPendiente(null)}
        onConfirm={(bebidas) => { if (comboPendiente) agregarLinea(comboPendiente, bebidas); setComboPendiente(null); }}
      />
      <ConfirmModal open={!!confirmPedido} onClose={() => setConfirmPedido(null)} onConfirm={async () => { if (confirmPedido) await deletePedido(confirmPedido); }} title="¿Eliminar pedido?" description="Esta acción eliminará el pedido y no se puede deshacer." />
      <ConfirmModal open={confirmBulk} onClose={() => setConfirmBulk(false)} onConfirm={handleDeleteEnLote} title={`¿Eliminar ${seleccionExistente.length} pedidos?`} description="Se eliminarán todos los pedidos seleccionados. Esta acción no se puede deshacer." confirmLabel={`Sí, eliminar ${seleccionExistente.length}`} trabajandoLabel="Eliminando..." />
      <AlertModal open={!!alertMsg} onClose={() => setAlertMsg(null)} title="Faltan datos" description={alertMsg ?? ""} />
    </div>
  );
}
