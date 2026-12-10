"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ESTADOS_MESA_COLOR, ESTADOS_MESA_LABEL, EstadoMesa, Mesa } from "@/types";
import { formatCOP, formatDate } from "@/lib/utils";
import { QRCodeSVG } from "qrcode.react";
import { Input, Label, Select } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ConfirmModal, AlertModal } from "@/components/ui/modal";
import { QRMesaPrint } from "@/components/print/qr-mesa";
import { printElement } from "@/lib/print";

const ESTADO_MESA_BG: Record<EstadoMesa, string> = {
  disponible: "bg-emerald-500 hover:bg-emerald-600",
  ocupada: "bg-[#FF6B00] hover:bg-[#E55F00]",
  reservada: "bg-zinc-400 hover:bg-zinc-500",
};

/** Mesa dibujada como maqueta redonda con sillas segun capacidad. */
function MesaIcon({ mesa, activa, onClick }: { mesa: Mesa; activa: boolean; onClick: () => void }) {
  const chairs = Array.from({ length: mesa.capacidad });
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Mesa ${mesa.numero}, ${ESTADOS_MESA_LABEL[mesa.estado]}`}
      className="group relative mx-auto flex h-28 w-28 items-center justify-center"
    >
      {/* sillas alrededor */}
      {chairs.map((_, i) => {
        const angle = (360 / Math.max(mesa.capacidad, 1)) * i - 90;
        return (
          <span
            key={i}
            aria-hidden
            className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-800/80 ring-1 ring-white"
            style={{ transform: `translate(-50%,-50%) rotate(${angle}deg) translateY(-52px)` }}
          />
        );
      })}
      {/* mesa */}
      <span
        className={`relative flex h-20 w-20 flex-col items-center justify-center rounded-full text-white shadow-md ring-4 transition group-hover:scale-105 ${
          ESTADO_MESA_BG[mesa.estado]
        } ${activa ? "ring-black" : "ring-white/70"} ${mesa.estado === "ocupada" ? "animate-[mesaPulse_1.6s_ease-in-out_infinite]" : ""}`}
      >
        <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">Mesa</span>
        <span className="text-2xl font-black leading-none">{mesa.numero}</span>
        <span className="mt-0.5 text-[10px] tabular-nums opacity-90">
          {mesa.capacidad} pers.{mesa.pedidoActivoIds.length > 0 ? ` · ${mesa.pedidoActivoIds.length} ped.` : ""}
        </span>
      </span>
      <style>{`@keyframes mesaPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}`}</style>
    </button>
  );
}

export default function MesasPage() {
  const { mesas, updateMesa, deleteMesa, addMesa, pedidos } = useStore();
  const { user } = useAuth();
  const isAdmin = user?.rol === "admin";
  const [numero, setNumero] = useState("");
  const [capacidad, setCapacidad] = useState("4");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [confirmMesa, setConfirmMesa] = useState<Mesa | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [alertTitle, setAlertTitle] = useState("Acción no permitida");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mesaSelId, setMesaSelId] = useState<string | null>(null);
  const [editCap, setEditCap] = useState<string | null>(null);
  const [editCapError, setEditCapError] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const toggleSelect = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectedMesas = mesas.filter((m) => selected.has(m.id));
  const mesaSel = mesas.find((m) => m.id === mesaSelId) || null;
  const activosSel = mesaSel ? pedidos.filter((p) => mesaSel.pedidoActivoIds.includes(p.id)) : [];
  const urlMesa = (numeroM: string) => `${typeof window !== "undefined" ? window.location.origin : "http://localhost:3003"}/m/${numeroM}`;

  useEffect(() => {
    if (!mesaSelId && mesas.length > 0) setMesaSelId(mesas[0].id);
  }, [mesas, mesaSelId]);
  useEffect(() => { setEditCap(null); setEditCapError(""); }, [mesaSelId]);

  const handleToggle = (m: Mesa) => {
    const next = m.estado === "disponible" ? "ocupada" : m.estado === "ocupada" ? "reservada" : "disponible";
    updateMesa(m.id, { estado: next });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const num = numero.trim();
    if (!num) return setError("Numero requerido");
    if (mesas.some((m) => m.numero === num)) return setError(`Mesa ${num} ya existe`);
    const cap = parseInt(capacidad, 10);
    if (!cap || cap < 1 || cap > 12) return setError("Capacidad 1-12");
    const id = `m${Date.now()}`;
    addMesa({ id, numero: num, estado: "disponible", capacidad: cap, pedidoActivoIds: [], updatedAt: new Date().toISOString() });
    setNumero("");
    setCapacidad("4");
    setError("");
    setShowForm(false);
    setMesaSelId(id);
  };

  const handleDelete = (m: Mesa) => {
    if (m.pedidoActivoIds.length > 0) { setAlertTitle("Acción no permitida"); setAlertMsg("No se puede eliminar mesa con pedidos activos"); return; }
    setConfirmMesa(m);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Mesas</h1>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label="Guía de Mesas"
            title="Guía de Mesas"
            className="h-7 w-7 rounded-full bg-black text-white text-sm font-black flex items-center justify-center hover:bg-zinc-800"
          >?</button>
        </div>
        <div className="flex gap-2 self-start items-center flex-wrap">
          <span className="text-xs bg-zinc-900 text-white px-3 py-1.5 rounded-full tabular-nums">{mesas.length} mesas</span>
          <span className="text-xs bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full tabular-nums">{mesas.filter((m) => m.estado === "disponible").length} disponibles</span>
          <span className="text-xs bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-full tabular-nums">{mesas.filter((m) => m.estado === "ocupada").length} ocupadas</span>
          <span className="text-xs bg-zinc-50 border border-zinc-200 px-3 py-1.5 rounded-full tabular-nums">{mesas.filter((m) => m.estado === "reservada").length} reservadas</span>
          {isAdmin && <Button size="sm" onClick={() => setShowForm(!showForm)}>{showForm ? "Cerrar" : "+ Nueva mesa"}</Button>}
          <Button size="sm" variant="outline" onClick={() => setSelected(new Set(mesas.map((m) => m.id)))}>Seleccionar todas</Button>
          <Button size="sm" variant="outline" onClick={() => setSelected(new Set())}>Limpiar</Button>
          <Button size="sm" disabled={selected.size === 0} onClick={() => printElement("print-qr-batch")}>Imprimir {selected.size > 0 ? `${selected.size} QR` : "varios QR"}</Button>
        </div>
        {selected.size > 0 && <p className="text-xs text-zinc-500 text-right w-full">{selected.size} seleccionada(s) para impresión</p>}
      </div>

      {isAdmin && showForm && (
        <Card className="border-[#FF6B00]/20">
          <CardContent className="pt-4">
            <form onSubmit={handleCreate} className="grid md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <Label>Numero *</Label>
                <Input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="4" />
              </div>
              <div className="md:col-span-4">
                <Label>Capacidad</Label>
                <Select value={capacidad} onChange={(e) => setCapacidad(e.target.value)}>
                  {[1,2,3,4,5,6,8,10,12].map((n) => <option key={n} value={String(n)}>{n} personas</option>)}
                </Select>
              </div>
              <div className="md:col-span-4">
                <Button type="submit" className="w-full">Crear mesa</Button>
              </div>
              {error && <p className="md:col-span-12 text-sm text-red-600 bg-red-50 p-2 rounded-xl">{error}</p>}
              <p className="md:col-span-12 text-xs text-zinc-400">Numero unico, genera QR /m/{"{numero}"} automaticamente. Solo admin puede crear.</p>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid lg:grid-cols-[1fr_340px] gap-4 items-start">
        {/* ===== Plano / maqueta del local ===== */}
        <div className="overflow-hidden rounded-3xl border-2 border-black/15 bg-[#f7f2e7] shadow-inner">
          {/* barra / cocina */}
          <div className="flex items-center justify-between bg-[#1d1d1f] px-4 py-2.5 text-white">
            <span className="text-[11px] font-black tracking-[0.25em]">COCINA · BARRA</span>
            <span className="hidden sm:flex gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className="h-4 w-7 rounded-t-md bg-white/20" />
              ))}
            </span>
            <span className="text-[11px] font-bold text-white/50">PICK-UP</span>
          </div>

          <div
            className="relative px-3 py-5 sm:px-6"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.05) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          >
            {/* ventana lateral */}
            <div className="pointer-events-none absolute inset-y-10 left-1 hidden w-2 rounded bg-sky-200/80 sm:block" aria-hidden />

            {mesas.length === 0 ? (
              <p className="py-16 text-center text-sm text-zinc-500">Sin mesas. {isAdmin ? "Crea la primera con + Nueva mesa." : "Pide a un admin crear mesas."}</p>
            ) : (
              <div className="grid grid-cols-2 gap-x-2 gap-y-6 min-[480px]:grid-cols-3 xl:grid-cols-4">
                {mesas.map((m) => (
                  <div key={m.id} className="relative flex flex-col items-center">
                    <MesaIcon mesa={m} activa={mesaSelId === m.id} onClick={() => setMesaSelId(m.id)} />
                    <label
                      className="mt-1 flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-600"
                      title="Marcar para imprimir su QR"
                    >
                      <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleSelect(m.id)} className="h-3.5 w-3.5 accent-[#FF6B00]" />
                      QR
                    </label>
                    {selected.has(m.id) && <span className="pointer-events-none absolute right-1 top-0 rounded-full bg-[#FF6B00] px-2 py-0.5 text-[10px] font-bold text-white">✓ QR</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* entrada */}
          <div className="flex items-stretch gap-0 border-t-2 border-dashed border-black/20 bg-white/50">
            <div className="flex-1 px-4 py-2 text-[11px] font-bold tracking-widest text-zinc-500">SALÓN</div>
            <div className="flex items-center gap-2 bg-black px-5 py-2 text-[11px] font-black tracking-[0.25em] text-white">
              <span aria-hidden>🚪</span> ENTRADA
            </div>
            <div className="flex-1 px-4 py-2 text-right text-[11px] font-bold tracking-widest text-zinc-400">TERRAZA →</div>
          </div>
        </div>

        {/* ===== Detalle de la mesa tocada ===== */}
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row justify-between items-center border-b border-black/[0.06]">
            <p className="font-semibold tracking-tight text-lg">{mesaSel ? `Mesa ${mesaSel.numero}` : "Detalle de mesa"}</p>
            {mesaSel && <Badge className={ESTADOS_MESA_COLOR[mesaSel.estado]}>{ESTADOS_MESA_LABEL[mesaSel.estado]}</Badge>}
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {!mesaSel ? (
              <p className="text-sm text-zinc-500">Toca una mesa del plano para ver sus pedidos, QR y acciones.</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-zinc-50 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-zinc-400">Capacidad</p>
                    <p className="font-bold tabular-nums">{mesaSel.capacidad} pers.</p>
                  </div>
                  <div className="rounded-xl bg-zinc-50 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-zinc-400">Pedidos</p>
                    <p className="font-bold tabular-nums">{mesaSel.pedidoActivoIds.length}</p>
                  </div>
                  <div className="rounded-xl bg-zinc-50 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-zinc-400">Total</p>
                    <p className="font-bold tabular-nums">{formatCOP(activosSel.reduce((a, p) => a + p.total, 0))}</p>
                  </div>
                </div>
                {/* Editor de capacidad: UX visible, stepper +/- con guardado explícito */}
                <div className="rounded-xl border border-[#FF6B00]/20 bg-amber-50/50 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold tracking-tight">Ajustar capacidad</p>
                      <p className="text-[11px] text-zinc-500">Sillas alrededor de la mesa · 1 a 12 personas</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-8 p-0 text-lg"
                        onClick={() => {
                          const cur = editCap !== null ? parseInt(editCap, 10) : mesaSel.capacidad;
                          const next = Math.max(1, cur - 1);
                          setEditCap(String(next)); setEditCapError("");
                        }}
                        aria-label="Quitar una silla"
                      >−</Button>
                      <span className="w-10 text-center text-lg font-black tabular-nums">
                        {editCap !== null ? editCap : mesaSel.capacidad}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-8 p-0 text-lg"
                        onClick={() => {
                          const cur = editCap !== null ? parseInt(editCap, 10) : mesaSel.capacidad;
                          const next = Math.min(12, cur + 1);
                          setEditCap(String(next)); setEditCapError("");
                        }}
                        aria-label="Agregar una silla"
                      >+</Button>
                    </div>
                  </div>
                  {editCap !== null && editCap !== String(mesaSel.capacidad) ? (
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          const cap = parseInt(editCap!, 10);
                          if (!cap || cap < 1 || cap > 12) { setEditCapError("1 a 12"); return; }
                          updateMesa(mesaSel.id, { capacidad: cap });
                          setEditCap(null); setEditCapError("");
                        }}
                      >Guardar · {editCap} pers.</Button>
                      <Button size="sm" variant="outline" onClick={() => { setEditCap(null); setEditCapError(""); }}>Cancelar</Button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-zinc-400">Usa − / + y luego Guardar para actualizar el plano.</p>
                  )}
                  {editCapError && <p className="mt-1 text-xs text-red-600">{editCapError}</p>}
                </div>

                {activosSel.length > 0 ? (
                  <div className="space-y-1 rounded-xl bg-zinc-50 p-2.5">
                    {activosSel.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs">
                        <span className="font-medium">{p.id}</span>
                        <span className="capitalize">{p.estado}</span>
                        <span className="tabular-nums">{formatCOP(p.total)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed p-3 text-center text-xs text-zinc-400">Sin pedidos activos, mesa lista para QR</p>
                )}

                <div className="flex justify-center rounded-2xl border border-black/[0.06] bg-white p-3">
                  <QRCodeSVG value={urlMesa(mesaSel.numero)} size={120} level="H" />
                </div>
                <p className="break-all text-center text-[11px] tracking-wide text-zinc-500">/m/{mesaSel.numero}</p>
                <p className="text-xs text-zinc-400">Actualizado {formatDate(mesaSel.updatedAt)}</p>

                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleToggle(mesaSel)}>Cambiar estado</Button>
                  <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(urlMesa(mesaSel.numero))}>Copiar link</Button>
                  <Button size="sm" variant="ghost" className="border border-[#FF6B00]/20 hover:bg-orange-50" onClick={() => printElement(`print-qr-${mesaSel.numero}`)}>Imprimir QR con marca</Button>
                  <Link href={`/m/${mesaSel.numero}`} className="inline-flex items-center justify-center rounded-full bg-[#FF6B00] px-3 py-2 text-xs font-bold text-white hover:bg-[#E55F00]">
                    Abrir menú público
                  </Link>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-600">
                  <input type="checkbox" checked={selected.has(mesaSel.id)} onChange={() => toggleSelect(mesaSel.id)} className="accent-[#FF6B00]" />
                  Incluir en impresión de QR ({selected.size} seleccionada{selected.size === 1 ? "" : "s"})
                </label>
                {isAdmin && (
                  <Button size="sm" variant="ghost" className="w-full text-red-600 hover:bg-red-50" onClick={() => handleDelete(mesaSel)} disabled={mesaSel.pedidoActivoIds.length > 0}>
                    Eliminar mesa
                  </Button>
                )}
                {!isAdmin && <p className="text-[11px] text-zinc-400">Solo admin crea/elimina mesas</p>}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* zonas imprimibles QR: una por mesa + lote */}
      {mesas.map((m) => (
        <div key={`print-${m.id}`} id={`print-qr-${m.numero}`} className="hidden print:block">
          <QRMesaPrint numero={m.numero} url={urlMesa(m.numero)} />
        </div>
      ))}
      <div id="print-qr-batch" className="hidden print:block">
        <div className="grid grid-cols-2 gap-4 p-4">
          {selectedMesas.length > 0 ? selectedMesas.map((m) => (
            <div key={m.id} className="break-inside-avoid border p-2">
              <QRMesaPrint numero={m.numero} url={urlMesa(m.numero)} />
            </div>
          )) : <p className="text-sm text-zinc-500">Selecciona mesas para imprimir</p>}
        </div>
      </div>

      <Card className="border-[#FF6B00]/20 bg-orange-50/50">
        <CardContent className="pt-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-600 tracking-tight">
            <span className="font-semibold">Leyenda:</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-emerald-500" /> Disponible</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#FF6B00]" /> Ocupada</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-zinc-400" /> Reservada</span>
            <span className="text-xs text-zinc-400">Marca “QR” en la mesa para imprimir varios códigos.</span>
          </div>
        </CardContent>
      </Card>
      <ConfirmModal
        open={!!confirmMesa}
        onClose={() => setConfirmMesa(null)}
        onConfirm={() => { if (confirmMesa) { deleteMesa(confirmMesa.id); setAlertTitle("Listo"); setAlertMsg("Mesa eliminada correctamente"); } }}
        title={confirmMesa ? `Eliminar Mesa ${confirmMesa.numero}?` : "Eliminar mesa?"}
        description="Se eliminará la mesa y su QR. Esta acción no se puede deshacer."
      />
      <AlertModal open={!!alertMsg} onClose={() => setAlertMsg(null)} title={alertTitle} description={alertMsg ?? ""} />
      {/* Guía del módulo Mesas */}
      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowHelp(false)} aria-hidden />
          <div className="relative w-full max-w-lg rounded-[20px] bg-white shadow-2xl border border-black/10 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-[#0A0A0A] px-5 py-4 flex items-center gap-3 shrink-0">
              <span className="h-9 w-9 rounded-full bg-white text-black flex items-center justify-center font-black">?</span>
              <div>
                <p className="text-white font-black tracking-tight leading-none">Guía — Mesas</p>
                <p className="text-white/60 text-[11px] tracking-widest uppercase">Módulo de mesas</p>
              </div>
              <button onClick={() => setShowHelp(false)} className="ml-auto text-white/60 hover:text-white text-xl leading-none px-2">×</button>
            </div>
            <div className="overflow-auto px-5 py-4 space-y-4 text-sm leading-relaxed">
              <div>
                <p className="font-bold">1. Plano</p>
                <p className="text-zinc-600">Toca una mesa del plano para seleccionarla. El color indica el estado: <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block"/> disponible</span>, <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#FF6B00] inline-block"/> ocupada</span>, <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-zinc-400 inline-block"/> reservada.</span> Las sillas alrededor reflejan la capacidad.</p>
              </div>
              <div>
                <p className="font-bold">2. Detalle de la mesa</p>
                <p className="text-zinc-600">A la derecha (o abajo en móvil) ves capacidad, pedidos activos y total. El QR abre <code className="bg-zinc-100 px-1 rounded">/m/{"{numero}"}</code> para que el cliente pida sin mesero.</p>
              </div>
              <div>
                <p className="font-bold">3. Capacidad</p>
                <p className="text-zinc-600">En “Ajustar capacidad” usa <b>− / +</b> y luego <b>Guardar</b>. Cambia las sillas del plano y se guarda en Supabase. Rango 1–12.</p>
              </div>
              <div>
                <p className="font-bold">4. Estado</p>
                <p className="text-zinc-600"><b>Cambiar estado</b> rota entre disponible → ocupada → reservada. Se sincroniza con los pedidos (al pagar, la mesa vuelve a disponible si no quedan activos).</p>
              </div>
              <div>
                <p className="font-bold">5. QR y enlaces</p>
                <p className="text-zinc-600"><b>Copiar link</b> copia el enlace de la mesa. <b>Imprimir QR con marca</b> imprime la tarjeta con logo. Marca la casilla <b>QR</b> en varias mesas y usa <b>Imprimir varios QR</b> arriba.</p>
              </div>
              <div>
                <p className="font-bold">6. Crear / Eliminar</p>
                <p className="text-zinc-600">Solo admin ve <b>+ Nueva mesa</b> (número único) y <b>Eliminar mesa</b>. No se puede eliminar una mesa con pedidos activos.</p>
              </div>
            </div>
            <div className="px-5 pb-5 pt-3 flex justify-end border-t border-black/5 shrink-0">
              <Button onClick={() => setShowHelp(false)} className="bg-[#FF6B00] hover:bg-[#E55F00]">Entendido</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
