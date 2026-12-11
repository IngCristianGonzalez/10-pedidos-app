"use client";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { formatCOP, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FacturaPrint } from "@/components/print/factura";
import { printElement, usePaperSize } from "@/lib/print";
import { PaperSizeSelector } from "@/components/print/paper-selector";

export default function ReportesPage() {
  const { pedidos, facturas } = useStore();
  const [filtro, setFiltro] = useState<"hoy" | "semana" | "mes" | "todos">("hoy");
  const [facturaSel, setFacturaSel] = useState<string | null>(null);

  const filtrados = useMemo(() => {
    const now = new Date();
    return pedidos.filter((p) => {
      if (filtro === "todos") return true;
      const d = new Date(p.createdAt);
      if (filtro === "hoy") return d.toDateString() === now.toDateString();
      if (filtro === "semana") return (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24) <= 7;
      if (filtro === "mes") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      return true;
    });
  }, [pedidos, filtro]);

  const pagados = filtrados.filter((p) => p.estado === "pagado");
  const ventas = pagados.reduce((a, p) => a + p.total, 0);
  const porMedio = (medio: string) => pagados.filter((p) => p.medioPago === medio).reduce((a, p) => a + p.total, 0);
  const efectivo = porMedio("efectivo");
  const transferencia = porMedio("transferencia");
  const ticketPromedio = pagados.length ? Math.round(ventas / pagados.length) : 0;

  const topProductos = useMemo(() => {
    const map = new Map<string, { nombre: string; qty: number; total: number }>();
    pagados.forEach((p) => p.items.forEach((i) => {
      const cur = map.get(i.nombre) || { nombre: i.nombre, qty: 0, total: 0 };
      cur.qty += i.cantidad; cur.total += i.subtotal; map.set(i.nombre, cur);
    }));
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [pagados]);
  const maxTopQty = Math.max(1, ...topProductos.map((t) => t.qty));

  // Ventas por día últimos 7 días para gráfica
  const ventasPorDia = useMemo(() => {
    const dias: { label: string; total: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() - i);
      const label = d.toLocaleDateString("es-CO", { weekday: "short" }).slice(0,3);
      const total = pagados.filter((p) => new Date(p.createdAt).toDateString() === d.toDateString()).reduce((a, p) => a + p.total, 0);
      dias.push({ label, total });
    }
    return dias;
  }, [pagados]);
  const maxDia = Math.max(1, ...ventasPorDia.map((d) => d.total));

  const facturasFiltradas = useMemo(() => {
    const now = new Date();
    return facturas.filter((f) => {
      if (filtro === "todos") return true;
      const d = new Date(f.createdAt);
      if (filtro === "hoy") return d.toDateString() === now.toDateString();
      if (filtro === "semana") return (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24) <= 7;
      if (filtro === "mes") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      return true;
    });
  }, [facturas, filtro]);
  const totalFacturas = facturasFiltradas.reduce((a, f) => a + f.total, 0);

  const totalPagos = efectivo + transferencia || 1;
  const pctEfectivo = Math.round((efectivo / totalPagos) * 100);
  const pctTransf = 100 - pctEfectivo;

  const exportCSV = () => {
    const header = "ID,Mesa,Estado,Total,MedioPago,Fecha,Items\n";
    const rows = filtrados.map((p) => `${p.id},${p.mesa},${p.estado},${p.total},${p.medioPago || ""},${p.createdAt},"${p.items.map((i) => `${i.cantidad}x${i.nombre}`).join(" | ")}"`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `gigi-reporte-${filtro}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const exportCSVFacturas = () => {
    const header = "Consecutivo,Pedido,Mesa,Total,MedioPago,Fecha\n";
    const rows = facturasFiltradas.map((f) => `${f.consecutivo},${f.pedidoId},${f.numeroMesa},${f.total},${f.medioPago},${f.createdAt}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `gigi-facturas-${filtro}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const [paper, setPaper] = usePaperSize();

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      {/* Header pastel crema con filtros */}
      <div className="rounded-3xl bg-[#FFF7ED] border border-[#FFD8B5] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#7A3B00]">Reportes</h1>
          <p className="text-xs text-[#B45309] mt-0.5">Resumen claro para cerrar caja · {pagados.length} pedidos pagados · {facturasFiltradas.length} facturas</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white rounded-full p-1 border border-[#FFD8B5] shadow-sm">
            {(["hoy", "semana", "mes", "todos"] as const).map((f) => (
              <button key={f} onClick={() => setFiltro(f)} className={`px-4 py-1.5 rounded-full text-xs font-black capitalize transition ${filtro === f ? "bg-[#FF6B00] text-white shadow" : "text-[#7A3B00] hover:bg-[#FFF1E6]"}`}>{f}</button>
            ))}
          </div>
          <PaperSizeSelector value={paper} onChange={setPaper} />
          <Button size="sm" variant="outline" className="rounded-full border-[#FFD8B5] bg-white hover:bg-[#FFF1E6] text-[#7A3B00]" onClick={exportCSV}>CSV pedidos</Button>
          <Button size="sm" variant="outline" className="rounded-full border-[#FFD8B5] bg-white hover:bg-[#FFF1E6] text-[#7A3B00]" onClick={exportCSVFacturas}>CSV facturas</Button>
        </div>
      </div>

      {/* KPIs pastel */}
      <div className="grid md:grid-cols-4 gap-3">
        <div className="rounded-3xl bg-[#FFF1E6] border border-[#FFD8B5] p-5">
          <p className="text-[11px] tracking-[0.14em] font-black text-[#9A3412]">VENTAS {filtro.toUpperCase()}</p>
          <p className="text-2xl font-black tracking-tight text-[#7A3B00] mt-1 tabular-nums">{formatCOP(ventas)}</p>
          <p className="text-xs text-[#B45309] mt-1">{pagados.length} pedidos · ticket {formatCOP(ticketPromedio)}</p>
          <div className="mt-3 flex gap-1">
            {ventasPorDia.map((d) => (
              <div key={d.label} className="flex-1 h-8 flex items-end">
                <div className="w-full rounded-full bg-[#FF6B00]" style={{ height: `${(d.total / maxDia) * 100}%`, minHeight: d.total>0 ? "6px" : "2px", opacity: 0.85 }} title={`${d.label}: ${formatCOP(d.total)}`} />
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[#9A3412]/60 mt-1 text-center">Últimos 7 días</p>
        </div>
        <div className="rounded-3xl bg-[#E6F4EA] border border-[#B7E4C7] p-5">
          <div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] font-black text-[#14532D]">EFECTIVO</p><p className="text-xl font-black text-[#14532D] mt-1 tabular-nums">{formatCOP(efectivo)}</p></div><span className="h-9 w-9 rounded-2xl bg-white border border-[#B7E4C7] grid place-items-center text-sm">💵</span></div>
          <p className="text-xs text-[#2F6B3A] mt-2">{pagados.filter((p)=>p.medioPago==="efectivo").length} pagos · {pctEfectivo}%</p>
          <div className="mt-2 h-2 rounded-full bg-white border border-[#B7E4C7] overflow-hidden"><div className="h-full bg-[#22C55E]" style={{width:`${pctEfectivo}%`}} /></div>
        </div>
        <div className="rounded-3xl bg-[#E8ECFF] border border-[#C3D7FF] p-5">
          <div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] font-black text-[#1E3A8A]">TRANSFERENCIA</p><p className="text-xl font-black text-[#1E3A8A] mt-1 tabular-nums">{formatCOP(transferencia)}</p></div><span className="h-9 w-9 rounded-2xl bg-white border border-[#C3D7FF] grid place-items-center text-sm">📲</span></div>
          <p className="text-xs text-[#3B5BDB] mt-2">{pagados.filter((p)=>p.medioPago==="transferencia").length} pagos · {pctTransf}%</p>
          <div className="mt-2 h-2 rounded-full bg-white border border-[#C3D7FF] overflow-hidden"><div className="h-full bg-[#3B82F6]" style={{width:`${pctTransf}%`}} /></div>
        </div>
        <div className="rounded-3xl bg-[#FFF8D6] border border-[#FFE99A] p-5">
          <div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] font-black text-[#713F12]">FACTURAS</p><p className="text-xl font-black text-[#713F12] mt-1 tabular-nums">{facturasFiltradas.length} · {formatCOP(totalFacturas)}</p></div><span className="h-9 w-9 rounded-2xl bg-white border border-[#FFE99A] grid place-items-center text-sm">🧾</span></div>
          <p className="text-xs text-[#8A5A00] mt-2">Promedio {formatCOP(ticketPromedio)}</p>
          <div className="mt-2 h-2 rounded-full bg-white border border-[#FFE1A8] overflow-hidden"><div className="h-full bg-[#F59E0B]" style={{width: `${Math.min(100, facturasFiltradas.length*8)}%`}} /></div>
        </div>
      </div>

      {/* Gráficas pastel */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="rounded-3xl border-[#FFE1C4] lg:col-span-2">
          <CardHeader className="pb-2"><p className="font-black tracking-tight text-[#7A3B00]">Ventas últimos 7 días <span className="font-normal text-zinc-500 text-xs">· pagados</span></p></CardHeader>
          <CardContent>
            {ventas === 0 ? <p className="text-sm text-zinc-400 py-8 text-center">Aún sin ventas en este periodo</p> : (
              <div className="flex items-end gap-2 h-36 px-2">
                {ventasPorDia.map((d) => (
                  <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5">
                    <span className="text-[11px] font-black text-[#9A3412] tabular-nums">{d.total>0 ? formatCOP(d.total).replace(" ","") : "—"}</span>
                    <div className="w-full rounded-t-2xl bg-gradient-to-t from-[#FF6B00] to-[#FFD8B5] border border-[#FFD8B5] transition-all" style={{ height: `${Math.max(6, (d.total / maxDia) * 100)}%` }} title={`${d.label}: ${formatCOP(d.total)}`} />
                    <span className="text-[11px] font-bold text-[#7A3B00] capitalize">{d.label}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-[#E0E7FF]">
          <CardHeader className="pb-2"><p className="font-black tracking-tight text-[#1E3A8A]">Cómo pagan</p></CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            <div className="h-28 w-28 rounded-full border-[10px] border-[#E6F4EA] relative overflow-hidden" style={{ background: `conic-gradient(#3B82F6 0 ${pctTransf}%, #22C55E ${pctTransf}% 100%)` }}>
              <div className="absolute inset-3 rounded-full bg-white grid place-items-center">
                <span className="text-xs font-black text-zinc-700">{pagados.length} pagos</span>
              </div>
            </div>
            <div className="w-full space-y-2 text-sm">
              <div className="flex justify-between items-center p-2 rounded-xl bg-[#E6F4EA] border border-[#B7E4C7]"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]"/> Efectivo</span><span className="font-black tabular-nums">{pctEfectivo}% · {formatCOP(efectivo)}</span></div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-[#E8ECFF] border border-[#C3D7FF]"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]"/> Transferencia</span><span className="font-black tabular-nums">{pctTransf}% · {formatCOP(transferencia)}</span></div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-4 items-start">
        <Card className="rounded-3xl overflow-hidden border-[#FFE1C4]">
          <CardHeader className="flex flex-row justify-between items-center bg-[#FFF7ED] border-b border-[#FFD8B5]">
            <p className="font-black tracking-tight text-[#7A3B00]">Pedidos <span className="font-normal text-zinc-500">· {filtrados.length} · {filtro}</span></p>
            <Button size="sm" className="h-8 rounded-full bg-[#FF6B00] hover:bg-[#E55F00] text-white" onClick={()=>window.print()}>Imprimir</Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[380px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FFF1E6] text-[#7A3B00] sticky top-0 text-[11px] tracking-wide border-b border-[#FFD8B5]">
                  <tr><th className="p-2.5 text-left font-black">Pedido</th><th className="p-2.5 font-black">Estado</th><th className="p-2.5 font-black">Pago</th><th className="p-2.5 text-right font-black">Total</th><th className="p-2.5 font-black">Fecha</th></tr>
                </thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id} className="border-t border-[#FFF1E6] hover:bg-[#FFF7ED] even:bg-[#FFFBF5]">
                      <td className="p-2.5"><span className="font-black text-[#1F2937]">{p.id}</span> <span className="text-[#9A3412] text-xs">· M{p.mesa}</span></td>
                      <td className="p-2.5 text-center"><span className="capitalize text-xs font-black px-2.5 py-1 rounded-full bg-[#E8ECFF] text-[#1E3A8A] border border-[#C3D7FF]">{p.estado}</span></td>
                      <td className="p-2.5 text-center text-xs capitalize font-bold text-[#7A3B00]">{p.medioPago || "—"}</td>
                      <td className="p-2.5 text-right font-black tabular-nums text-[#7A3B00]">{formatCOP(p.total)}</td>
                      <td className="p-2.5 text-xs text-zinc-600">{formatDate(p.createdAt)}</td>
                    </tr>
                  ))}
                  {filtrados.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-zinc-400">Sin datos para <b>{filtro}</b> — cambia el filtro o registra ventas.</td></tr>}
                </tbody>
                {filtrados.length > 0 && (
                  <tfoot className="bg-[#FF6B00] text-white font-black sticky bottom-0">
                    <tr><td colSpan={3} className="p-2.5 text-right text-xs tracking-wide">TOTAL PAGADO</td><td className="p-2.5 text-right tabular-nums">{formatCOP(ventas)}</td><td></td></tr>
                  </tfoot>
                )}
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="rounded-3xl border-[#FFE1C4]">
            <CardHeader className="pb-2"><p className="font-black tracking-tight text-[#7A3B00]">Top productos <span className="text-zinc-500 font-normal text-xs">· pagados</span></p></CardHeader>
            <CardContent className="space-y-3">
              {topProductos.length === 0 ? <p className="text-sm text-zinc-400">Aún sin ventas en este periodo.</p> : topProductos.map((t, i) => (
                <div key={t.nombre} className="space-y-1">
                  <div className="flex justify-between items-center">
                    <div className="flex gap-2 items-center min-w-0"><span className="h-6 w-6 rounded-full bg-[#FFF1E6] border border-[#FFD8B5] text-[#9A3412] grid place-items-center text-xs font-black shrink-0">{i + 1}</span><span className="font-bold text-sm truncate text-[#1F2937]">{t.nombre}</span></div>
                    <span className="text-xs font-black tabular-nums text-[#7A3B00]">{t.qty} uds</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#FFF7ED] border border-[#FFD8B5] overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FFB088]" style={{ width: `${(t.qty / maxTopQty) * 100}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-zinc-500"><span>{formatCOP(t.total)}</span><span>{Math.round((t.qty / Math.max(1, pagados.reduce((a,p)=>a+p.items.reduce((s,i)=>s+i.cantidad,0),0))) * 100)}% del volumen</span></div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-[#FFE1C4]">
            <CardHeader className="flex flex-row justify-between items-center pb-2"><p className="font-black tracking-tight text-[#7A3B00]">Facturas <span className="font-normal text-zinc-500 text-xs">({facturasFiltradas.length})</span></p><Button size="sm" variant="outline" className="h-7 text-xs rounded-full border-[#FFD8B5] bg-[#FFF7ED] hover:bg-[#FFF1E6]" onClick={exportCSVFacturas}>CSV</Button></CardHeader>
            <CardContent className="space-y-2 max-h-[240px] overflow-auto pr-1">
              {facturasFiltradas.length === 0 && <p className="text-sm text-zinc-400 text-center py-6">Cobra en Caja para generar facturas.</p>}
              {facturasFiltradas.map((f) => (
                <div key={f.id} className="flex justify-between items-center bg-[#FFFBF5] border border-[#FFD8B5] rounded-2xl p-3 hover:bg-[#FFF1E6]">
                  <div className="min-w-0">
                    <p className="font-black text-sm tracking-tight truncate text-[#1F2937]">{f.consecutivo} <span className="font-normal text-zinc-500">· M{f.numeroMesa} · {f.pedidoId}</span></p>
                    <p className="text-xs text-zinc-500">{formatDate(f.createdAt)} · <span className="capitalize">{f.medioPago}</span> · {formatCOP(f.total)}</p>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 text-xs shrink-0 rounded-full bg-white" onClick={() => { setFacturaSel(f.id); setTimeout(() => printElement("print-factura", paper), 150); }}>Reimprimir</Button>
                </div>
              ))}
              {facturaSel && facturas.find((f) => f.id === facturaSel) && <div className="hidden print:block"><FacturaPrint factura={facturas.find((f) => f.id === facturaSel)!} paper={paper} /></div>}
            </CardContent>
          </Card>

          <div className="rounded-3xl bg-gradient-to-br from-[#FFF7ED] to-[#FFEEDB] border border-[#FFD8B5] p-5">
            <p className="text-[11px] tracking-[0.18em] font-black text-[#9A3412]">CIERRE {filtro.toUpperCase()}</p>
            <div className="mt-3 space-y-2 text-sm text-[#7A3B00]">
              <div className="flex justify-between"><span>Ventas brutas</span><span className="font-black tabular-nums">{formatCOP(ventas)}</span></div>
              <div className="flex justify-between"><span>Efectivo</span><span className="font-bold tabular-nums text-[#14532D]">{formatCOP(efectivo)}</span></div>
              <div className="flex justify-between"><span>Transferencia</span><span className="font-bold tabular-nums text-[#1E3A8A]">{formatCOP(transferencia)}</span></div>
              <div className="bg-white rounded-2xl border border-[#FFD8B5] p-3 flex justify-between items-center mt-2"><span className="font-black text-[#7A3B00]">Neto caja</span><span className="font-black tabular-nums text-lg text-[#FF6B00]">{formatCOP(ventas)}</span></div>
              <div className="flex justify-between text-xs text-zinc-500"><span>Facturas</span><span>{facturasFiltradas.length} · {formatCOP(totalFacturas)}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
