"use client";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore, calcTotal } from "@/lib/store";
import { formatCOP } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea, Label, Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DetallePedido, ESTADOS_COLOR, ESTADOS_LABEL, CategoriaProducto } from "@/types";
import { AlertModal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { QRCodeSVG } from "qrcode.react";
import { HorarioBanner } from "@/components/horario-banner";
import { useHorario } from "@/lib/horario";
import { useNegocioConfig } from "@/lib/transferencia";
import { whatsappPedidoUrl } from "@/lib/whatsapp";

export default function MesaPublicPage() {
  const params = useParams<{ mesaId: string }>();
  const idOrNumero = decodeURIComponent(params.mesaId || "");
  const { mesas, productos, pedidos, crearPedido, avanzarPedido } = useStore();
  const { isOpen } = useHorario();
  const [carrito, setCarrito] = useState<DetallePedido[]>([]);
  const [notas, setNotas] = useState("");
  const [ok, setOk] = useState<string | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [catActiva, setCatActiva] = useState<string>("todas");
  const [showPago, setShowPago] = useState(false);
  const [referencia, setReferencia] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { datos: datosTransf } = useNegocioConfig();
  // QR dinámico Nequi (requiere NEXT_PUBLIC_NEQUI_DYNAMIC_QR=1 + credenciales server)
  const NEQUI_DINAMICO = process.env.NEXT_PUBLIC_NEQUI_DYNAMIC_QR === "1";
  const [modoManual, setModoManual] = useState(false);
  const [qrDyn, setQrDyn] = useState<{ qrValue: string; transactionId: string } | null>(null);
  const [qrStaticOk, setQrStaticOk] = useState(true);
  const [qrEstado, setQrEstado] = useState<"idle" | "generando" | "pendiente" | "aprobado" | "expirado" | "rechazado" | "fallido" | "error">("idle");
  const [qrError, setQrError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopPoll = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  useEffect(() => stopPoll, []);
  const mesa = mesas.find((m) => m.numero === idOrNumero || m.id === idOrNumero);
  const pedidosMesa = mesa ? pedidos.filter((p) => p.mesa === mesa.numero || p.mesaId === mesa.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];
  const pedidoActivo = pedidosMesa.find((p) => !["pagado", "cancelado"].includes(p.estado));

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
    if (!mesa || enviando) return;
    if (!isOpen) { setAlertMsg("Estamos cerrados en este momento. Vuelve en el horario de atención."); return; }
    if (carrito.length === 0) { setAlertMsg("Agrega al menos 1 producto al carrito"); return; }
    setEnviando(true);
    const r = await crearPedido({ mesa: mesa.numero, items: carrito, notas, creadoPor: "qr", esQr: true });
    setEnviando(false);
    if (!r.ok) { setAlertMsg(r.error); return; }
    setCarrito([]);
    setNotas("");
    setOk(r.pedidoId);
  };

  const finalizarPrepago = async (notaRef: string) => {
    if (!pedidoActivo || pedidoActivo.estado !== "pendiente") return;
    stopPoll();
    const r = await avanzarPedido(pedidoActivo.id, {
      estado: "pendiente", // prepago: sigue pendiente en cocina/caja, solo registra pago+factura
      medioPago: "transferencia",
      notaRef,
      crearFactura: !pedidoActivo.facturaId,
    });
    if (!r.ok) { setAlertMsg(r.error); return; }
    setShowPago(false);
    setReferencia("");
    setQrDyn(null);
    setQrEstado("idle");
    setModoManual(false);
    setOk(`¡Pago registrado! ${pedidoActivo.id} ya quedó en cocina.`);
  };

  const handlePagarTransferencia = () => {
    const notaRef = referencia.trim() ? ` | Ref transferencia: ${referencia.trim()}` : " | Pagado por transferencia (QR)";
    finalizarPrepago(notaRef);
  };

  const generarQRDinamico = async () => {
    if (!pedidoActivo || pedidoActivo.estado !== "pendiente") return;
    stopPoll();
    setQrError(null);
    setQrEstado("generando");
    try {
      const res = await fetch("/api/pagos/nequi/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId: pedidoActivo.id, valor: pedidoActivo.total }),
      });
      const json = await res.json();
      if (!json.ok) {
        if (json.error === "no_configurado") { setModoManual(true); setQrEstado("idle"); return; }
        throw new Error(json.error || "No se pudo generar el QR");
      }
      setQrDyn(json.data);
      setQrEstado("pendiente");
      let intentos = 0;
      pollRef.current = setInterval(async () => {
        intentos += 1;
        try {
          const r = await fetch(`/api/pagos/nequi/estado?qrValue=${encodeURIComponent(json.data.qrValue)}`);
          const j = await r.json();
          if (j.ok && j.data?.estado === "aprobado") {
            finalizarPrepago(` | Nequi QR ${json.data.transactionId}`);
            return;
          }
          if (j.ok && ["expirado", "rechazado", "fallido"].includes(j.data?.estado)) {
            stopPoll();
            setQrEstado(j.data.estado);
            return;
          }
        } catch { /* reintenta en el siguiente ciclo */ }
        if (intentos >= 100) {
          stopPoll();
          setQrError("Seguimos esperando confirmación. Si ya pagaste, avisa en caja con tu comprobante.");
        }
      }, 5000);
    } catch (e) {
      setQrEstado("error");
      setQrError((e as Error).message || "Error generando el QR");
    }
  };

  if (!mesa) {
    return (
      <div className="min-h-screen bg-[#fbfbfd] flex items-center justify-center p-6 text-center">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <p className="font-semibold tracking-tight">Mesa no encontrada</p>
            <p className="text-sm text-zinc-500 mt-1">Verifica el QR. Mesas validas: 1, 2, 3. Este link es /m/{idOrNumero}.</p>
            <p className="text-xs text-zinc-400 mt-3">Publico sin login escanea QR de mesa para pedir.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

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
            <p className="text-[11px] tracking-wide text-zinc-500 uppercase">Mesa {mesa.numero}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${mesa.estado === "disponible" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-orange-50 border-orange-200 text-orange-700"}`}>{mesa.estado}</span>
          {pedidoActivo && <Badge className={ESTADOS_COLOR[pedidoActivo.estado]}>{ESTADOS_LABEL[pedidoActivo.estado]}</Badge>}
        </div>
      </header>

      {ok && (() => {
        const ultimo = pedidos.find((p) => p.id === ok);
        const waUrl = ultimo ? whatsappPedidoUrl({
          numero: datosTransf.whatsapp || datosTransf.nequi,
          pedidoId: ultimo.id,
          mesa: mesa?.numero,
          items: ultimo.items,
          notas: ultimo.notas,
        }) : null;
        return (
          <div className="mx-4 mt-4 bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
            <p className="font-semibold tracking-tight text-emerald-800">Pedido enviado {ok}</p>
            <p className="text-sm text-emerald-700">Recibido en cocina. Te avisamos cuando este listo.</p>
            <div className="flex flex-col sm:flex-row gap-2 mt-3">
              {waUrl && (
                <a href={waUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 bg-[#25D366] text-white px-4 py-2.5 rounded-full font-bold text-sm hover:brightness-95">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.5 0 1.47 1.07 2.9 1.22 3.1.15.2 2.1 3.2 5.1 4.49.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 9.88 9.89c0 5.45-4.44 9.88-9.89 9.88zm8.42-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.9 11.9 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.47-8.41z" /></svg>
                  Confirmar por WhatsApp
                </a>
              )}
              <Button size="sm" variant="outline" onClick={() => setOk(null)}>Hacer otro pedido</Button>
            </div>
          </div>
        );
      })()}

      {pedidoActivo && (
        <div className="max-w-6xl mx-auto px-4 mt-4">
          <Card className="border-[#FF6B00]/20 bg-orange-50/30">
            <CardHeader className="pb-2">
              <p className="font-bold tracking-tight">Estado de tu pedido Mesa {mesa.numero}</p>
              <p className="text-xs text-zinc-500">Mesa {mesa.estado} • {formatDate(pedidoActivo.createdAt)}</p>
            </CardHeader>
            <CardContent>
              <div className="bg-white border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-sm">{pedidoActivo.id}</span>
                    <Badge className={ESTADOS_COLOR[pedidoActivo.estado]}>{ESTADOS_LABEL[pedidoActivo.estado]}</Badge>
                    <span className="text-xs bg-zinc-100 px-2 py-0.5 rounded-full">{formatCOP(pedidoActivo.total)}</span>
                  </div>
                  <p className="text-sm text-zinc-600 mt-1">{pedidoActivo.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(" • ")}</p>
                  {pedidoActivo.notas && <p className="text-xs text-zinc-400">Notas: {pedidoActivo.notas}</p>}
                </div>
                <span className="text-xs font-bold text-emerald-700 shrink-0">Recibido en cocina y en caja</span>
              </div>
              <a
                href={whatsappPedidoUrl({
                  numero: datosTransf.whatsapp || datosTransf.nequi,
                  pedidoId: pedidoActivo.id,
                  mesa: mesa?.numero,
                  items: pedidoActivo.items,
                  notas: pedidoActivo.notas,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex w-full items-center justify-center gap-2 bg-[#25D366] text-white px-4 py-2.5 rounded-full font-bold text-sm hover:brightness-95"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.5 0 1.47 1.07 2.9 1.22 3.1.15.2 2.1 3.2 5.1 4.49.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 9.88 9.89c0 5.45-4.44 9.88-9.89 9.88zm8.42-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.9 11.9 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.47-8.41z" /></svg>
                Enviar pedido por WhatsApp
              </a>
              {pedidoActivo.medioPago === "transferencia" && pedidoActivo.facturaId && (
                <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-sm text-emerald-800">
                  Pagado por transferencia — tu pedido ya está en cocina.
                </div>
              )}
              {pedidoActivo.estado === "pendiente" && (
                <div className="mt-3">
                  {!showPago ? (
                    <Button className="w-full" variant="outline" onClick={() => { setShowPago(true); setModoManual(false); setQrStaticOk(true); }}>
                      💳 Pagar por transferencia ({formatCOP(pedidoActivo.total)})
                    </Button>
                  ) : NEQUI_DINAMICO && !modoManual ? (
                    <div className="bg-white border border-purple-200 rounded-xl p-3 space-y-2 text-center">
                      <p className="font-bold text-sm">Pagar con Nequi <span className="text-xs font-normal text-zinc-500">QR con valor exacto</span></p>
                      {qrEstado === "idle" && (
                        <>
                          <p className="text-sm font-bold">Total: {formatCOP(pedidoActivo.total)}</p>
                          <Button className="w-full" onClick={generarQRDinamico}>Generar QR Nequi</Button>
                          <button className="text-xs text-zinc-500 underline" onClick={() => setModoManual(true)}>Prefiero transferir manual al {datosTransf.nequi}</button>
                        </>
                      )}
                      {qrEstado === "generando" && <p className="text-sm text-zinc-500 py-4">Generando tu QR…</p>}
                      {qrEstado === "pendiente" && qrDyn && (
                        <>
                          <div className="flex justify-center bg-white p-2">
                            <QRCodeSVG value={qrDyn.qrValue} size={200} level="M" />
                          </div>
                          <p className="text-sm font-bold">{formatCOP(pedidoActivo.total)}</p>
                          <p className="text-xs text-zinc-600">Escanea con tu app Nequi y confirma. Detectamos el pago solo ⏳</p>
                          {qrError && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">{qrError}</p>}
                          <Button variant="ghost" size="sm" onClick={() => { stopPoll(); setQrDyn(null); setQrEstado("idle"); }}>Cancelar</Button>
                        </>
                      )}
                      {(qrEstado === "expirado" || qrEstado === "rechazado" || qrEstado === "fallido") && (
                        <>
                          <p className="text-sm font-bold text-red-700">
                            {qrEstado === "expirado" ? "El QR venció (45 min)." : qrEstado === "rechazado" ? "El pago fue rechazado en Nequi." : "El pago falló."}
                          </p>
                          <Button className="w-full" onClick={generarQRDinamico}>Generar otro QR</Button>
                          <button className="text-xs text-zinc-500 underline" onClick={() => setModoManual(true)}>O transferir manual</button>
                        </>
                      )}
                      {qrEstado === "error" && (
                        <>
                          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{qrError || "Error con Nequi"}</p>
                          <Button className="w-full" onClick={generarQRDinamico}>Reintentar</Button>
                          <button className="text-xs text-zinc-500 underline" onClick={() => setModoManual(true)}>O transferir manual al {datosTransf.nequi}</button>
                        </>
                      )}
                      <div className="flex justify-end">
                        <Button variant="ghost" size="sm" onClick={() => { stopPoll(); setShowPago(false); setQrDyn(null); setQrEstado("idle"); }}>Cerrar</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border border-blue-200 rounded-xl p-3 space-y-2">
                      <p className="font-bold text-sm">Transferencia {datosTransf.titular}</p>
                      {datosTransf.qrImage && qrStaticOk ? (
                        <div className="flex justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={datosTransf.qrImage}
                            alt="QR Nequi Gigi Papas"
                            className="w-48 h-48 object-contain rounded-xl border bg-white"
                            onError={() => setQrStaticOk(false)}
                          />
                        </div>
                      ) : (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
                          📷 QR en camino — mientras tanto transfiere al Nequi <b>{datosTransf.nequi}</b> el valor exacto.
                        </div>
                      )}
                      <p className="text-xs text-center text-zinc-500">Escanea para pagar {formatCOP(pedidoActivo.total)}</p>
                      <div className="grid sm:grid-cols-2 gap-2 text-sm">
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                          <p className="text-xs text-zinc-500">Nequi</p>
                          <p className="font-black">{datosTransf.nequi}</p>
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                          <p className="text-xs text-zinc-500">Bancolombia</p>
                          <p className="font-black text-xs">{datosTransf.bancolombia}</p>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-600">{datosTransf.mensaje}</p>
                      <p className="text-sm font-bold">Total a transferir: {formatCOP(pedidoActivo.total)}</p>
                      <div>
                        <Label>Referencia / últimos dígitos (opcional)</Label>
                        <Input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ej: 1234 o comprobante #..." />
                      </div>
                      <div className="flex gap-2">
                        <Button className="flex-1" onClick={handlePagarTransferencia}>Ya pagué, enviar a cocina</Button>
                        <Button variant="ghost" onClick={() => setShowPago(false)}>Cerrar</Button>
                      </div>
                      {NEQUI_DINAMICO && (
                        <button className="text-xs text-purple-700 underline w-full text-center" onClick={() => setModoManual(false)}>
                          Volver al QR Nequi con valor exacto
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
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
              <div key={cat} id={`cat-${cat}`} className="scroll-mt-28">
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
                        <p className="text-[15px] font-bold leading-tight break-words text-pretty line-clamp-2">{p.nombre}</p>
                        <p className="mt-1 text-xs text-zinc-600 break-words whitespace-normal leading-relaxed text-pretty line-clamp-2 lg:line-clamp-none">{p.descripcion}</p>
                        <div className="mt-auto flex flex-col gap-2 lg:gap-2.5 pt-2.5 lg:pt-4 lg:flex-row lg:justify-between lg:items-center">
                          <span className="text-base lg:text-lg font-black text-[#FF6B00] tabular-nums">{formatCOP(p.precio)}{(() => { const q = carrito.find((c) => c.productoId === p.id)?.cantidad; return q ? <span className="ml-1.5 align-middle text-[10px] bg-[#FF6B00] text-white px-1.5 py-0.5 rounded-full font-bold tabular-nums">{q} en tu pedido</span> : null; })()}</span>
                          {isOpen ? (
                            <button onClick={() => addToCart(p.id)} className="w-full lg:w-auto rounded-full bg-[#FF6B00] px-4 lg:px-6 py-2.5 lg:py-3 text-sm font-black text-white hover:bg-[#E55F00] min-h-[44px] shadow-sm active:scale-[0.98] transition">Agregar</button>
                          ) : (
                            <span className="w-full lg:w-auto text-center rounded-full border bg-zinc-100 px-4 lg:px-6 py-2.5 lg:py-3 text-sm font-bold text-zinc-500 min-h-[44px] grid place-items-center">Cerrado</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {productosFiltrados.length === 0 && <p className="text-center text-zinc-400 py-8">Sin productos en {catActiva}</p>}
        </div>

        <Card id="tu-pedido" className="border-[#FF6B00]/20 h-fit lg:sticky lg:top-[68px] scroll-mt-24">
          <CardHeader><p className="font-semibold tracking-tight">Tu pedido Mesa {mesa.numero}</p></CardHeader>
          <CardContent className="space-y-3">
            {carrito.length === 0 ? <p className="text-sm text-zinc-400 text-center py-6 border-2 border-dashed rounded-2xl">Carrito vacio toca un producto</p> : (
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
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600" aria-label={`Quitar ${i.nombre}`} onClick={() => updateQty(i.productoId, 0)}>×</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div><Label>Notas cocina</Label><Textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Sin cebolla, extra queso..." rows={2} /></div>
            <div className="bg-[#1d1d1f] text-white rounded-2xl p-3 flex justify-between items-center"><span className="font-medium">Total · {carrito.reduce((a, i) => a + i.cantidad, 0)} ítems</span><span className="font-semibold text-[#FF6B00] tabular-nums">{formatCOP(totalCarrito)}</span></div>
            <Button className="w-full" size="lg" onClick={handlePedir} disabled={enviando || carrito.length === 0 || !isOpen}>{enviando ? "Enviando pedido..." : isOpen ? `Enviar pedido Mesa ${mesa.numero}` : "Cerrado ahora"}</Button>
          </CardContent>
        </Card>
      </main>

      <footer className="p-6 pb-28 lg:pb-6 text-center text-xs tracking-wide text-zinc-500">Gigi Papas Comidas Rapidas</footer>
      {carrito.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-black/95 backdrop-blur text-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 shadow-[0_-4px_16px_rgba(0,0,0,0.25)]">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-white/60 tabular-nums">{carrito.reduce((a, i) => a + i.cantidad, 0)} ítems</p>
            <p className="font-black text-[#FF6B00] tabular-nums truncate">{formatCOP(totalCarrito)}</p>
          </div>
          <button type="button" onClick={() => document.getElementById("tu-pedido")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="shrink-0 min-h-[44px] bg-[#FF6B00] hover:bg-[#E55F00] text-white px-5 py-2.5 rounded-full font-black text-sm active:scale-[0.98] transition">
            Ver mi pedido
          </button>
        </div>
      )}
      <AlertModal open={!!alertMsg} onClose={() => setAlertMsg(null)} title="Falta agregar productos" description={alertMsg ?? ""} />
    </div>
  );
}
