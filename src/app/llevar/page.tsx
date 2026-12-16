"use client";
import { useState } from "react";
import { useStore, calcTotal } from "@/lib/store";
import { formatCOP } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea, Label, Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AlertModal } from "@/components/ui/modal";
import { DetallePedido, CategoriaProducto } from "@/types";
import { HorarioBanner } from "@/components/horario-banner";
import { useHorario } from "@/lib/horario";
import { useNegocioConfig } from "@/lib/transferencia";
import { whatsappPedidoUrl } from "@/lib/whatsapp";

export default function LlevarPage() {
  const { productos, crearPedido } = useStore();
  const { isOpen } = useHorario();
  const { datos: datosTransf } = useNegocioConfig();
  const [carrito, setCarrito] = useState<DetallePedido[]>([]);
  const [notas, setNotas] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [okId, setOkId] = useState<string | null>(null);
  const [okWa, setOkWa] = useState<string | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [catActiva, setCatActiva] = useState<string>("todas");
  const [enviando, setEnviando] = useState(false);

  const addToCart = (productoId: string) => {
    const p = productos.find((x) => x.id === productoId);
    if (!p || !p.disponible) return;
    setCarrito((prev) => {
      const found = prev.find((i) => i.productoId === p.id);
      if (found) return prev.map((i) => (i.productoId === p.id ? { ...i, cantidad: i.cantidad + 1, subtotal: (i.cantidad + 1) * p.precio } : i));
      return [...prev, { productoId: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, subtotal: p.precio }];
    });
  };
  const updateQty = (productoId: string, qty: number) => {
    if (qty <= 0) setCarrito((prev) => prev.filter((i) => i.productoId !== productoId));
    else setCarrito((prev) => prev.map((i) => (i.productoId === productoId ? { ...i, cantidad: qty, subtotal: qty * i.precio } : i)));
  };

  const handlePedir = async () => {
    if (!isOpen) { setAlertMsg("Estamos cerrados en este momento. Vuelve en el horario de atención."); return; }
    if (carrito.length === 0) { setAlertMsg("Agrega al menos 1 producto al carrito"); return; }
    if (!nombre.trim()) { setAlertMsg("Escribe tu nombre para el pedido para llevar"); return; }
    setEnviando(true);
    const notaLlevar = `PARA LLEVAR · ${nombre.trim()}${telefono.trim() ? ` · Tel ${telefono.trim()}` : ""}${direccion.trim() ? ` · Dir ${direccion.trim()}` : ""}${notas.trim() ? ` · ${notas.trim()}` : ""}`;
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
      numero: datosTransf.whatsapp || datosTransf.nequi,
      pedidoId: pedidoId ?? undefined,
      nombre: nombre.trim(),
      telefono: telefono.trim() || undefined,
      direccion: direccion.trim() || undefined,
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
  const categorias: CategoriaProducto[] = ["papas", "hamburguesas", "perros", "salchipapas", "bebidas", "combos", "otros"];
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
          <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-none w-full max-w-full min-w-0 snap-x snap-mandatory scroll-smooth touch-pan-x" style={{ WebkitOverflowScrolling: "touch" }}>
            <button onClick={() => setCatActiva("todas")} className={`whitespace-nowrap shrink-0 snap-start px-4 py-2 rounded-full text-sm font-bold border ${catActiva === "todas" ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white border-black/10 hover:bg-zinc-50"}`}>Todas</button>
            {categorias.map((cat) => (
              <button key={cat} onClick={() => setCatActiva(cat)} className={`whitespace-nowrap shrink-0 snap-start px-4 py-2 rounded-full text-sm font-bold border capitalize ${catActiva === cat ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white border-black/10 hover:bg-zinc-50"}`}>{cat}</button>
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
                  {items.map((p) => (
                    <div key={p.id} className="group flex flex-col min-w-0 gap-3 rounded-2xl border bg-white p-3 sm:p-4 hover:border-[#FF6B00]/30 transition overflow-hidden sm:flex-row">
                      <button onClick={() => isOpen && addToCart(p.id)} disabled={!isOpen} className="relative w-full aspect-[16/10] sm:w-36 sm:h-36 sm:aspect-square shrink-0 overflow-hidden rounded-xl border bg-zinc-50 disabled:opacity-60">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.imagen} alt={p.nombre} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="text-base sm:text-[15px] font-bold leading-tight break-words">{p.nombre}</p>
                        <p className="mt-1.5 text-sm sm:text-xs text-zinc-600 break-words whitespace-normal leading-relaxed">{p.descripcion}</p>
                        <div className="mt-auto flex flex-col gap-2.5 pt-4 sm:flex-row sm:justify-between sm:items-center">
                          <span className="text-xl sm:text-lg font-black text-[#FF6B00]">{formatCOP(p.precio)}</span>
                          {isOpen ? (
                            <button onClick={() => addToCart(p.id)} className="w-full sm:w-auto rounded-full bg-[#FF6B00] px-6 py-3 sm:py-2.5 text-[15px] sm:text-sm font-black text-white hover:bg-[#E55F00] min-h-[44px]">Agregar</button>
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

        <Card className="border-[#FF6B00]/20 h-fit sticky top-[68px]">
          <CardHeader><p className="font-semibold tracking-tight">Tu pedido para llevar</p></CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Tu nombre *</Label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Cristian" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Tu teléfono</Label>
                <Input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="300..." inputMode="tel" />
              </div>
              <div>
                <Label>Dirección</Label>
                <Input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Barrio / dir" />
              </div>
            </div>
            {carrito.length === 0 ? <p className="text-sm text-zinc-400 text-center py-6 border-2 border-dashed rounded-2xl">Carrito vacío, toca un producto</p> : (
              <div className="space-y-2 max-h-64 overflow-auto">
                {carrito.map((i) => (
                  <div key={i.productoId} className="flex justify-between items-center bg-zinc-50 rounded-xl p-2.5">
                    <div className="flex-1">
                      <p className="font-medium text-sm tracking-tight">{i.nombre}</p>
                      <p className="text-xs text-zinc-500">{formatCOP(i.precio)} x {i.cantidad} = {formatCOP(i.subtotal)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => updateQty(i.productoId, i.cantidad - 1)}>-</Button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">{i.cantidad}</span>
                      <Button size="sm" variant="outline" onClick={() => updateQty(i.productoId, i.cantidad + 1)}>+</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div><Label>Notas</Label><Textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Sin cebolla, extra queso..." rows={2} /></div>
            <div className="bg-[#1d1d1f] text-white rounded-2xl p-3 flex justify-between items-center"><span className="font-medium">Total</span><span className="font-semibold text-[#FF6B00] tabular-nums">{formatCOP(totalCarrito)}</span></div>
            <Button className="w-full bg-[#25D366] hover:brightness-95 text-white" size="lg" onClick={handlePedir} disabled={carrito.length === 0 || !isOpen || enviando}>
              {enviando ? "Enviando..." : isOpen ? "Pedir por WhatsApp" : "Cerrado ahora"}
            </Button>
            <p className="text-[11px] text-zinc-400 text-center">Al pedir se guarda en cocina y se abre WhatsApp con todo tu pedido listo para enviar.</p>
          </CardContent>
        </Card>
      </main>

      <footer className="p-6 text-center text-xs tracking-wide text-zinc-500">Gigi Papas Comidas Rápidas · Para llevar</footer>
      <AlertModal open={!!alertMsg} onClose={() => setAlertMsg(null)} title="Revisa tu pedido" description={alertMsg ?? ""} />
    </div>
  );
}
