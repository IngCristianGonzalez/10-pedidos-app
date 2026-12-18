"use client";
import { useEffect, useState } from "react";
import { useStore, calcTotal } from "@/lib/store";
import { formatCOP } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea, Label, Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AlertModal } from "@/components/ui/modal";
import { DetallePedido, CategoriaProducto, Producto, resumenBebidas, requiereBebida } from "@/types";
import { ComboBebidasModal, opcionesBebidas } from "@/components/combo-bebidas-modal";
import { HorarioBanner } from "@/components/horario-banner";
import { useHorario } from "@/lib/horario";
import { useNegocioConfig } from "@/lib/transferencia";
import { whatsappPedidoUrl } from "@/lib/whatsapp";

export default function LlevarPage() {
  const { productos, crearPedido, categorias: categoriasStore } = useStore();
  const { isOpen } = useHorario();
  const { datos: datosTransf } = useNegocioConfig();
  const [carrito, setCarrito] = useState<DetallePedido[]>([]);
  const [comboPendiente, setComboPendiente] = useState<Producto | null>(null);
  const [notas, setNotas] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [okId, setOkId] = useState<string | null>(null);
  const [okWa, setOkWa] = useState<string | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [catActiva, setCatActiva] = useState<string>("todas");
  const [enviando, setEnviando] = useState(false);
  const [modo, setModo] = useState<"recojo" | "domicilio">("recojo");
  const [errores, setErrores] = useState<{ nombre?: string; telefono?: string; direccion?: string }>({});

  // Recuerda tus datos en este dispositivo para el próximo pedido.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("gigi_llevar_datos");
      if (!raw) return;
      const d = JSON.parse(raw) as { nombre?: string; telefono?: string; direccion?: string; modo?: "recojo" | "domicilio" };
      if (d.nombre) setNombre(d.nombre);
      if (d.telefono) setTelefono(d.telefono);
      if (d.direccion) setDireccion(d.direccion);
      if (d.modo === "domicilio" || d.modo === "recojo") setModo(d.modo);
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("gigi_llevar_datos", JSON.stringify({ nombre, telefono, direccion, modo })); } catch {}
  }, [nombre, telefono, direccion, modo]);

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

  const handlePedir = async () => {
    if (!isOpen) { setAlertMsg("Estamos cerrados en este momento. Vuelve en el horario de atención."); return; }
    if (carrito.length === 0) { setAlertMsg("Agrega al menos 1 producto al carrito"); return; }
    const telLimpio = telefono.replace(/\D/g, "");
    const err: typeof errores = {};
    if (!nombre.trim()) err.nombre = "Escribe tu nombre";
    if (!telLimpio) err.telefono = "Escribe tu teléfono para avisarte del pedido";
    else if (!(telLimpio.length === 10 || (telLimpio.length === 12 && telLimpio.startsWith("57")))) err.telefono = "Teléfono inválido: debe tener 10 dígitos (ej: 3001234567)";
    if (modo === "domicilio" && !direccion.trim()) err.direccion = "Escribe la dirección de entrega";
    setErrores(err);
    if (Object.keys(err).length > 0) {
      document.getElementById("llevar-datos")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setEnviando(true);
    const notaLlevar = `PARA LLEVAR · ${modo === "domicilio" ? "DOMICILIO" : "RECOJO EN LOCAL"} · ${nombre.trim()} · Tel ${telefono.trim()}${modo === "domicilio" ? ` · Dir ${direccion.trim()}` : ""}${notas.trim() ? ` · ${notas.trim()}` : ""}`;
    const items = [...carrito];
    // 1) Guarda en cocina (no bloquea el WhatsApp si falla el servidor)
    let pedidoId: string | null = null;
    const r = await crearPedido({ mesa: "LLEVAR", items, notas: notaLlevar, creadoPor: "llevar", esQr: false });
    if (r.ok) {
      pedidoId = r.pedidoId;
      setOkId(r.pedidoId);
    } else {
      setOkId(null);
    }
    // 2) Arma el mensaje de WhatsApp con TODO el pedido y lo abre
    const wa = whatsappPedidoUrl({
      numero: datosTransf.whatsapp,
      pedidoId: pedidoId ?? undefined,
      nombre: nombre.trim(),
      telefono: telefono.trim() || undefined,
      direccion: modo === "domicilio" ? direccion.trim() || undefined : undefined,
      items,
      notas: notas.trim() || undefined,
    });
    setOkWa(wa);
    setCarrito([]);
    setNotas("");
    setEnviando(false);
    window.open(wa, "_blank", "noopener");
    if (!r.ok) setAlertMsg(`Quedó listo para WhatsApp, pero no se guardó en cocina: ${r.error}`);
  };

  const disponibles = productos.filter((p) => p.disponible);
  const totalCarrito = calcTotal(carrito);
  const categorias: CategoriaProducto[] = Array.from(new Set<CategoriaProducto>([...categoriasStore, ...disponibles.map((p) => p.categoria)]));
  const productosFiltrados = catActiva === "todas" ? disponibles : disponibles.filter((p) => p.categoria === catActiva);

  return (
    <div className="min-h-screen bg-[#fbfbfd] overflow-x-hidden">
      <HorarioBanner />
      <header className="sticky top-0 z-20 material border-b border-black/[0.06] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-9 h-9 rounded-xl object-cover border border-black/10" />
          <div>
            <p className="font-semibold tracking-tight leading-none">Gigi Papas</p>
            <p className="text-[11px] tracking-wide text-zinc-500 uppercase">Para llevar · WhatsApp</p>
          </div>
        </div>
        <a href="/m/1" className="text-xs px-2.5 py-1 rounded-full border font-medium bg-white border-black/10">Estoy en mesa</a>
      </header>

      {okId && (
        <div className="mx-4 mt-4 bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="font-semibold tracking-tight text-emerald-800">Pedido enviado {okId}</p>
          <p className="text-sm text-emerald-700">Ya quedó en cocina y se abrió WhatsApp con tu pedido.</p>
          {okWa && (
            <a href={okWa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center justify-center gap-2 bg-[#25D366] text-white px-4 py-2.5 rounded-full font-bold text-sm hover:brightness-95 w-full">
              Reenviar por WhatsApp
            </a>
          )}
          <Button size="sm" className="mt-2 w-full" variant="outline" onClick={() => { setOkId(null); setOkWa(null); }}>Hacer otro pedido</Button>
        </div>
      )}

      <div id="menu" className="scroll-mt-28" />
      <main className="max-w-6xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-[1.4fr_0.9fr] gap-6 w-full min-w-0 overflow-hidden">
        <div className="space-y-6 min-w-0 w-full max-w-full overflow-hidden">
          <div className="sticky top-[57px] z-10 -mx-4 px-4 py-2 bg-[#fbfbfd]/95 backdrop-blur flex gap-2 overflow-x-auto scrollbar-none w-full max-w-full min-w-0 snap-x snap-mandatory scroll-smooth touch-pan-x lg:static lg:bg-transparent lg:backdrop-blur-0 lg:py-0 lg:pb-2" style={{ WebkitOverflowScrolling: "touch" }}>
            <button onClick={() => setCatActiva("todas")} className={`whitespace-nowrap shrink-0 snap-start px-4 py-2.5 rounded-full text-sm font-bold border min-h-[44px] ${catActiva === "todas" ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white border-black/10 hover:bg-zinc-50"}`}>Todas</button>
            {categorias.map((cat) => (
              <button key={cat} onClick={() => setCatActiva(cat)} className={`whitespace-nowrap shrink-0 snap-start px-4 py-2.5 rounded-full text-sm font-bold border min-h-[44px] capitalize ${catActiva === cat ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white border-black/10 hover:bg-zinc-50"}`}>{cat}</button>
            ))}
          </div>

          {categorias.filter((cat) => catActiva === "todas" ? productosFiltrados.some((p) => p.categoria === cat) : cat === catActiva).map((cat) => {
            const items = productosFiltrados.filter((p) => p.categoria === cat);
            if (items.length === 0) return null;
            return (
              <div key={cat} className="scroll-mt-28">
                <div className="flex items-baseline gap-2 mb-3">
                  <h2 className="text-lg font-black capitalize tracking-tight">{cat}</h2>
                  <span className="text-xs bg-zinc-100 px-2 py-0.5 rounded-full">{items.length} opciones</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 sm:gap-3 w-full min-w-0">
                  {items.map((p) => (
                    <div key={p.id} className="group flex flex-col lg:flex-row min-w-0 gap-2 lg:gap-3 rounded-2xl border bg-white p-2 sm:p-3 lg:p-4 hover:border-[#FF6B00]/30 transition overflow-hidden">
                      <button onClick={() => isOpen && addToCart(p.id)} disabled={!isOpen} className="relative w-full aspect-[4/3] lg:w-36 lg:h-36 lg:aspect-square shrink-0 overflow-hidden rounded-xl border bg-zinc-50 disabled:opacity-60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.imagen} alt={p.nombre} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="text-[15px] lg:text-[15px] font-bold leading-tight break-words line-clamp-2">{p.nombre}</p>
                        <p className="mt-1 text-xs lg:text-xs text-zinc-600 break-words whitespace-normal leading-relaxed line-clamp-2 lg:line-clamp-none">{p.descripcion}</p>
                        <div className="mt-auto flex flex-col gap-2 lg:gap-2.5 pt-2.5 lg:pt-4 lg:flex-row lg:justify-between lg:items-center">
                          <span className="text-base lg:text-lg font-black text-[#FF6B00] tabular-nums">{formatCOP(p.precio)}{(() => { const q = carrito.find((c) => c.productoId === p.id)?.cantidad; return q ? <span className="ml-1.5 align-middle text-[10px] bg-[#FF6B00] text-white px-1.5 py-0.5 rounded-full font-bold tabular-nums">{q} en tu pedido</span> : null; })()}</span>
                          {isOpen ? (
                            <button onClick={() => addToCart(p.id)} className="w-full lg:w-auto rounded-full bg-[#FF6B00] px-4 lg:px-6 py-2.5 lg:py-3 text-sm lg:text-sm font-black text-white hover:bg-[#E55F00] min-h-[44px] active:scale-[0.98] transition">Agregar</button>
                          ) : (
                            <span className="w-full sm:w-auto text-center rounded-full border bg-zinc-100 px-6 py-3 text-sm font-bold text-zinc-500">Cerrado</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <Card id="llevar-datos" className="border-[#FF6B00]/20 h-fit lg:sticky lg:top-[68px] scroll-mt-24">
          <CardHeader><p className="font-semibold tracking-tight">Tu pedido para llevar</p></CardHeader>
          <CardContent className="space-y-3">
            <ol className="flex gap-1 text-[11px] font-bold text-zinc-500">
              <li className="flex-1 text-center bg-zinc-50 border rounded-lg py-1.5">1. Elige</li>
              <li className="flex-1 text-center bg-orange-50 border border-orange-200 text-[#FF6B00] rounded-lg py-1.5">2. Tus datos</li>
              <li className="flex-1 text-center bg-zinc-50 border rounded-lg py-1.5">3. WhatsApp</li>
            </ol>
            <div>
              <Label>¿Cómo lo recibes? *</Label>
              <div className="grid grid-cols-2 gap-2 mt-1" role="radiogroup" aria-label="Modo de entrega">
                <button type="button" role="radio" aria-checked={modo === "recojo"} onClick={() => setModo("recojo")} className={`min-h-[44px] rounded-xl border px-3 py-2.5 text-sm font-bold ${modo === "recojo" ? "bg-black text-white border-black" : "bg-white hover:bg-zinc-50"}`}>Recojo en el local</button>
                <button type="button" role="radio" aria-checked={modo === "domicilio"} onClick={() => setModo("domicilio")} className={`min-h-[44px] rounded-xl border px-3 py-2.5 text-sm font-bold ${modo === "domicilio" ? "bg-black text-white border-black" : "bg-white hover:bg-zinc-50"}`}>Domicilio</button>
              </div>
            </div>
            <div>
              <Label htmlFor="llevar-nombre">Tu nombre *</Label>
              <Input id="llevar-nombre" value={nombre} onChange={(e) => { setNombre(e.target.value); setErrores((x) => ({ ...x, nombre: undefined })); }} placeholder="Ej. Cristian" autoComplete="name" aria-invalid={!!errores.nombre} />
              {errores.nombre && <p role="alert" className="text-xs text-red-600 mt-1">{errores.nombre}</p>}
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
              <div>
                <Label htmlFor="llevar-tel">Tu teléfono *</Label>
                <Input id="llevar-tel" value={telefono} onChange={(e) => { setTelefono(e.target.value.replace(/[^0-9+ ]/g, "")); setErrores((x) => ({ ...x, telefono: undefined })); }} placeholder="3001234567" inputMode="tel" autoComplete="tel" aria-invalid={!!errores.telefono} />
                {errores.telefono && <p role="alert" className="text-xs text-red-600 mt-1">{errores.telefono}</p>}
              </div>
              {modo === "domicilio" && (
                <div>
                  <Label htmlFor="llevar-dir">Dirección *</Label>
                  <Input id="llevar-dir" value={direccion} onChange={(e) => { setDireccion(e.target.value); setErrores((x) => ({ ...x, direccion: undefined })); }} placeholder="Barrio / dir" autoComplete="street-address" aria-invalid={!!errores.direccion} />
                  {errores.direccion && <p role="alert" className="text-xs text-red-600 mt-1">{errores.direccion}</p>}
                </div>
              )}
            </div>
            {modo === "recojo" && <p className="text-xs text-zinc-500 bg-zinc-50 border rounded-xl p-2.5">Recoges en el local. Te avisamos por WhatsApp cuando esté listo.</p>}
            {carrito.length === 0 ? <p className="text-sm text-zinc-400 text-center py-6 border-2 border-dashed rounded-2xl">Carrito vacío, toca un producto</p> : (
              <div className="space-y-2 max-h-64 overflow-auto">
                {carrito.map((i) => (
                  <div key={i.id ?? i.productoId} className="flex justify-between items-center bg-zinc-50 rounded-xl p-2.5">
                    <div className="flex-1">
                      <p className="font-medium text-sm tracking-tight">{i.nombre}</p>
                      {i.bebidas && i.bebidas.length > 0 && <p className="text-[11px] font-bold text-[#FF6B00]">Bebidas: {resumenBebidas(i)}</p>}
                      <p className="text-xs text-zinc-500">{formatCOP(i.precio)} x {i.cantidad} = {formatCOP(i.subtotal)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => updateQty(i.id ?? i.productoId, i.cantidad - 1)}>-</Button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">{i.cantidad}</span>
                      <Button size="sm" variant="outline" onClick={() => updateQty(i.id ?? i.productoId, i.cantidad + 1)}>+</Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600" aria-label={`Quitar ${i.nombre}`} onClick={() => updateQty(i.id ?? i.productoId, 0)}>×</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {carrito.length > 0 && <button type="button" className="text-xs font-bold text-zinc-500 hover:text-red-600 underline" onClick={() => setCarrito([])}>Vaciar pedido</button>}
            <div><Label>Notas</Label><Textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Sin cebolla, extra queso..." rows={2} /></div>
            <div className="bg-[#1d1d1f] text-white rounded-2xl p-3 flex justify-between items-center"><span className="font-medium">Total · {carrito.reduce((a, i) => a + i.cantidad, 0)} ítems</span><span className="font-semibold text-[#FF6B00] tabular-nums">{formatCOP(totalCarrito)}</span></div>
            <Button className="w-full bg-[#25D366] hover:brightness-95 text-white" size="lg" onClick={handlePedir} disabled={carrito.length === 0 || !isOpen || enviando}>
              {enviando ? "Enviando..." : isOpen ? "Pedir por WhatsApp" : "Cerrado ahora"}
            </Button>
            <p className="text-[11px] text-zinc-400 text-center">Al pedir se guarda en cocina y se abre WhatsApp con todo tu pedido listo para enviar.</p>
          </CardContent>
        </Card>
      </main>

      <footer className="p-6 pb-28 lg:pb-6 text-center text-xs tracking-wide text-zinc-500">Gigi Papas Comidas Rápidas · Para llevar</footer>
      {carrito.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-black/95 backdrop-blur text-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 shadow-[0_-4px_16px_rgba(0,0,0,0.25)]">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-white/60 tabular-nums">{carrito.reduce((a, i) => a + i.cantidad, 0)} ítems</p>
            <p className="font-black text-[#FF6B00] tabular-nums truncate">{formatCOP(totalCarrito)}</p>
          </div>
          <button type="button" onClick={() => document.getElementById("llevar-datos")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="shrink-0 min-h-[44px] bg-[#25D366] hover:brightness-95 text-white px-5 py-2.5 rounded-full font-black text-sm active:scale-[0.98] transition">
            Ver mi pedido
          </button>
        </div>
      )}
      <ComboBebidasModal
        producto={comboPendiente}
        opciones={opcionesBebidas(productos)}
        onClose={() => setComboPendiente(null)}
        onConfirm={(bebidas) => { if (comboPendiente) agregarLinea(comboPendiente, bebidas); setComboPendiente(null); }}
      />
      <AlertModal open={!!alertMsg} onClose={() => setAlertMsg(null)} title="Revisa tu pedido" description={alertMsg ?? ""} />
    </div>
  );
}
