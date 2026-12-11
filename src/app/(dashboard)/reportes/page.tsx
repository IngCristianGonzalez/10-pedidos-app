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
    <div className="space-y-5">
      {/* Header: negro cocina + selector periodo */}
      <div className="rounded-2xl bg-black text-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Reportes</h1>
          <p className="text-xs text-white/60 tracking-wide">Ventas y cierre · {pagados.length} pedidos pagados · {facturasFiltradas.length} facturas</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white/10 rounded-full p-1">
            {(["hoy", "semana", "mes", "todos"] as const).map((f) => (
              <button key={f} onClick={() => setFiltro(f)} className={`px-4 py-1.5 rounded-full text-xs font-black capitalize transition ${filtro === f ? "bg-[#FF6B00] text-white shadow" : "text-white/70 hover:text-white"}`}>{f}</button>
            ))}
          </div>
          <PaperSizeSelector value={paper} onChange={setPaper} />
        </div>
      </div>

      {/* KPIs: 1 hero negro + 3 claros con acento */}
      <div className="grid md:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-black text-white p-5 relative overflow-hidden">
          <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-[#FF6B00]/30" aria-hidden />
          <p className="text-[11px] tracking-[0.18em] text-white/50 font-bold">VENTAS {filtro.toUpperCase()}</p>
          <p className="text-2xl font-black tracking-tight mt-1 tabular-nums">{formatCOP(ventas)}</p>
          <p className="text-xs text-white/60 mt-1">{pagados.length} pedidos · ticket {formatCOP(ticketPromedio)}</p>
          <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-[#FF6B00]" style={{ width: `${Math.min(100, pagados.length ? 100 : 0)}%` }} />
          </div>
        </div>
        <Card className="border-black/5"><CardContent className="pt-5"><div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] text-zinc-500 font-bold">EFECTIVO</p><p className="text-xl font-black tabular-nums mt-1">{formatCOP(efectivo)}</p></div><span className="h-8 w-8 rounded-xl bg-emerald-100 grid place-items-center">💵</span></div><p className="text-xs text-zinc-500 mt-2">{pagados.filter((p) => p.medioPago === "efectivo").length} pagos</p></CardContent></Card>
        <Card className="border-black/5"><CardContent className="pt-5"><div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] text-zinc-500 font-bold">TRANSFERENCIA</p><p className="text-xl font-black tabular-nums mt-1">{formatCOP(transferencia)}</p></div><span className="h-8 w-8 rounded-xl bg-blue-100 grid place-items-center">📲</span></div><p className="text-xs text-zinc-500 mt-2">{pagados.filter((p) => p.medioPago === "transferencia").length} pagos</p></CardContent></Card>
        <Card className="border-black/5"><CardContent className="pt-5"><div className="flex justify-between items-start"><div><p className="text-[11px] tracking-[0.14em] text-zinc-500 font-bold">FACTURAS</p><p className="text-xl font-black tabular-nums mt-1">{facturasFiltradas.length} · {formatCOP(totalFacturas)}</p></div><span className="h-8 w-8 rounded-xl bg-orange-100 grid place-items-center">🧾</span></div><p className="text-xs text-zinc-500 mt-2">Ticket promedio {formatCOP(ticketPromedio)}</p></CardContent></Card>
      </div>

      <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-4 items-start">
        <Card className="overflow-hidden border-black/10">
          <CardHeader className="flex flex-row justify-between items-center bg-zinc-50 border-b">
            <p className="font-black tracking-tight">Pedidos · {filtro} <span className="font-normal text-zinc-500">({filtrados.length})</span></p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={exportCSV} className="h-8">CSV</Button>
              <Button size="sm" className="h-8 bg-black hover:bg-zinc-800 text-white" onClick={() => window.print()}>Imprimir</Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-black text-white sticky top-0 text-[11px] tracking-wide">
                  <tr><th className="p-2.5 text-left font-bold">Pedido</th><th className="p-2.5 font-bold">Estado</th><th className="p-2.5 font-bold">Pago</th><th className="p-2.5 text-right font-bold">Total</th><th className="p-2.5 font-bold">Fecha</th></tr>
                </thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id} className="border-t hover:bg-orange-50/50 even:bg-zinc-50/50">
                      <td className="p-2.5"><span className="font-black">{p.id}</span> <span className="text-zinc-500 text-xs">· M{p.mesa}</span></td>
                      <td className="p-2.5 text-center"><span className="capitalize text-xs font-bold px-2 py-1 rounded-full bg-zinc-900 text-white">{p.estado}</span></td>
                      <td className="p-2.5 text-center text-xs capitalize font-medium">{p.medioPago || "—"}</td>
                      <td className="p-2.5 text-right font-black tabular-nums">{formatCOP(p.total)}</td>
                      <td className="p-2.5 text-xs text-zinc-600">{formatDate(p.createdAt)}</td>
                    </tr>
                  ))}
                  {filtrados.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-zinc-400">Sin datos para <b>{filtro}</b> — cambia el filtro o registra ventas.</td></tr>}
                </tbody>
                {filtrados.length > 0 && (
                  <tfoot className="bg-black text-white font-black sticky bottom-0">
                    <tr><td colSpan={3} className="p-2.5 text-right text-xs tracking-wide">TOTAL PAGADO</td><td className="p-2.5 text-right tabular-nums">{formatCOP(ventas)}</td><td></td></tr>
                  </tfoot>
                )}
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="border-black/10">
            <CardHeader className="pb-2"><p className="font-black tracking-tight">Top productos <span className="text-zinc-500 font-normal">· pagados</span></p></CardHeader>
            <CardContent className="space-y-3">
              {topProductos.length === 0 ? <p className="text-sm text-zinc-400">Aún sin ventas en este periodo.</p> : topProductos.map((t, i) => (
                <div key={t.nombre} className="space-y-1">
                  <div className="flex justify-between items-center">
                    <div className="flex gap-2 items-center min-w-0"><span className="h-6 w-6 rounded-full bg-black text-white grid place-items-center text-xs font-black shrink-0">{i + 1}</span><span className="font-bold text-sm truncate">{t.nombre}</span></div>
                    <span className="text-xs font-black tabular-nums">{t.qty} uds</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div className="h-full bg-[#FF6B00]" style={{ width: `${(t.qty / maxTopQty) * 100}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-zinc-500"><span>{formatCOP(t.total)}</span><span>{Math.round((t.qty / Math.max(1, pagados.reduce((a,p)=>a+p.items.reduce((s,i)=>s+i.cantidad,0),0))) * 100)}% del volumen</span></div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-black/10">
            <CardHeader className="flex flex-row justify-between items-center pb-2"><p className="font-black tracking-tight">Facturas <span className="font-normal text-zinc-500">({facturasFiltradas.length})</span></p><Button size="sm" variant="outline" className="h-7 text-xs" onClick={exportCSVFacturas}>CSV</Button></CardHeader>
            <CardContent className="space-y-2 max-h-[280px] overflow-auto pr-1">
              {facturasFiltradas.length === 0 && <p className="text-sm text-zinc-400 text-center py-6">Cobra en Caja para generar facturas.</p>}
              {facturasFiltradas.map((f) => (
                <div key={f.id} className="flex justify-between items-center border rounded-xl p-3 hover:bg-zinc-50">
                  <div className="min-w-0">
                    <p className="font-black text-sm tracking-tight truncate">{f.consecutivo} <span className="font-normal text-zinc-500">· M{f.numeroMesa} · {f.pedidoId}</span></p>
                    <p className="text-xs text-zinc-500">{formatDate(f.createdAt)} · <span className="capitalize">{f.medioPago}</span> · {formatCOP(f.total)}</p>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={() => { setFacturaSel(f.id); setTimeout(() => printElement("print-factura", paper), 150); }}>Reimprimir</Button>
                </div>
              ))}
              {facturaSel && facturas.find((f) => f.id === facturaSel) && <div className="hidden print:block"><FacturaPrint factura={facturas.find((f) => f.id === facturaSel)!} paper={paper} /></div>}
            </CardContent>
          </Card>

          <div className="rounded-2xl bg-[#FF6B00] text-white p-5">
            <p className="text-[11px] tracking-[0.18em] font-black text-white/80">CIERRE {filtro.toUpperCase()}</p>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-white/80">Ventas brutas</span><span className="font-black tabular-nums">{formatCOP(ventas)}</span></div>
              <div className="flex justify-between"><span className="text-white/80">Efectivo</span><span className="font-bold tabular-nums">{formatCOP(efectivo)}</span></div>
              <div className="flex justify-between"><span className="text-white/80">Transferencia</span><span className="font-bold tabular-nums">{formatCOP(transferencia)}</span></div>
              <div className="border-t border-white/20 pt-3 flex justify-between text-base"><span className="font-black">Neto caja</span><span className="font-black tabular-nums text-lg">{formatCOP(ventas)}</span></div>
              <div className="flex justify-between text-xs text-white/70"><span>Facturas</span><span>{facturasFiltradas.length} · {formatCOP(totalFacturas)}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
