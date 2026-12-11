"use client";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { formatCOP, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FacturaPrint } from "@/components/print/factura";
import { printElement, usePaperSize } from "@/lib/print";
import { PaperSizeSelector } from "@/components/print/paper-selector";

export default function ReportesPage() {
  const { pedidos, facturas } = useStore();
  const [filtro, setFiltro] = useState<"hoy" | "semana" | "mes" | "todos">("hoy");
  const [facturaSel, setFacturaSel] = useState<string | null>(null);
  const [verTodasFacturas, setVerTodasFacturas] = useState(false);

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
  const facturasVisibles = verTodasFacturas ? facturasFiltradas : facturasFiltradas.slice(0, 4);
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
    <div className="space-y-4 max-w-[1400px] mx-auto" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Header e-brisk */}
      <div className="rounded-xl border bg-white shadow-sm" style={{ borderColor: "#e3e8ef", background: "white" }}>
        <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.14em] font-semibold" style={{ color: "#75818c" }}>GIGI PAPAS · REPORTES</p>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ fontFamily: "IBM Plex Sans, Inter, sans-serif", color: "#143B5E" }}>Cumplimiento de ventas</h1>
            <p className="text-xs mt-1" style={{ color: "#45556c" }}>{pagados.length} pedidos pagados · {facturasFiltradas.length} facturas · ticket {formatCOP(ticketPromedio)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg p-1" style={{ background: "#f1f1f6" }}>
              {(["hoy", "semana", "mes", "todos"] as const).map((f) => (
                <button key={f} onClick={() => setFiltro(f)} className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize transition ${filtro === f ? "bg-white shadow-sm" : "hover:text-[#143B5E]"}`} style={filtro===f ? { color: "#143B5E" } : { color: "#616161" }}>{f}</button>
              ))}
            </div>
            <PaperSizeSelector value={paper} onChange={setPaper} />
          </div>
        </div>
        <div className="px-5 pb-3 flex flex-wrap gap-2 border-t" style={{ borderColor: "#f1f5f9" }}>
          <Button size="sm" variant="outline" onClick={exportCSV} className="h-8 text-xs rounded-md border-[#FFD8B5] hover:bg-[#FFF7ED]">Exportar pedidos CSV</Button>
          <Button size="sm" variant="outline" onClick={exportCSVFacturas} className="h-8 text-xs rounded-md border-[#FFD8B5] hover:bg-[#FFF7ED]">Exportar facturas CSV</Button>
          <Button size="sm" onClick={()=>window.print()} className="h-8 text-xs rounded-md text-white" style={{ background: "#FF6B00" }}>Imprimir</Button>
        </div>
      </div>

      {/* KPIs - colorimetría e-brisk: blanco + borde sutil, acento solo en borde superior */}
      <div className="grid md:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border p-4 shadow-sm" style={{ borderColor: "#e3e8ef", borderTop: "3px solid #FF6B00" }}>
          <p className="text-xs font-semibold tracking-wide" style={{ color: "#75818c" }}>Ventas {filtro}</p>
          <p className="text-xl font-bold mt-1 tabular-nums" style={{ color: "#143B5E" }}>{formatCOP(ventas)}</p>
          <p className="text-xs mt-1" style={{ color: "#45556c" }}>{pagados.length} pedidos</p>
        </div>
        <div className="rounded-xl bg-white border p-4 shadow-sm" style={{ borderColor: "#e3e8ef", borderTop: "3px solid #2e9462" }}>
          <p className="text-xs font-semibold tracking-wide" style={{ color: "#75818c" }}>Efectivo</p>
          <p className="text-xl font-bold mt-1 tabular-nums" style={{ color: "#1b2530" }}>{formatCOP(efectivo)}</p>
          <p className="text-xs mt-1" style={{ color: "#45556c" }}>{pagados.filter(p=>p.medioPago==="efectivo").length} pagos</p>
        </div>
        <div className="rounded-xl bg-white border p-4 shadow-sm" style={{ borderColor: "#e3e8ef", borderTop: "3px solid #1e6395" }}>
          <p className="text-xs font-semibold tracking-wide" style={{ color: "#75818c" }}>Transferencia</p>
          <p className="text-xl font-bold mt-1 tabular-nums" style={{ color: "#1b2530" }}>{formatCOP(transferencia)}</p>
          <p className="text-xs mt-1" style={{ color: "#45556c" }}>{pagados.filter(p=>p.medioPago==="transferencia").length} pagos</p>
        </div>
        <div className="rounded-xl bg-white border p-4 shadow-sm" style={{ borderColor: "#e3e8ef", borderTop: "3px solid #FF6B00" }}>
          <p className="text-xs font-semibold tracking-wide" style={{ color: "#75818c" }}>Facturas</p>
          <p className="text-xl font-bold mt-1 tabular-nums" style={{ color: "#1b2530" }}>{facturasFiltradas.length} · {formatCOP(totalFacturas)}</p>
          <p className="text-xs mt-1" style={{ color: "#45556c" }}>Ticket {formatCOP(ticketPromedio)}</p>
        </div>
      </div>

      {/* Fila principal: Pedidos + facturas debajo | Top + Cierre debajo top */}
      <div className="grid lg:grid-cols-[1.35fr_0.65fr] gap-4 items-start">
        <div className="space-y-4">
          <div className="rounded-xl bg-white border shadow-sm overflow-hidden" style={{ borderColor: "#e3e8ef" }}>
            <div className="px-4 py-3 flex items-center justify-between border-b" style={{ borderColor: "#f1f5f9", background: "#f8fafc" }}>
              <p className="text-sm font-semibold" style={{ color: "#143B5E" }}>Pedidos <span className="font-normal" style={{ color: "#75818c" }}>· {filtro} ({filtrados.length})</span></p>
              <span className="text-xs px-2 py-1 rounded-full border" style={{ borderColor: "#cad5e2", color: "#45556c", background: "white" }}>{pagados.length} pagados</span>
            </div>
            <div className="overflow-auto" style={{ maxHeight: filtrados.length > 8 ? "460px" : "auto" }}>
              <table className="w-full text-sm">
                <thead className="sticky top-0 text-xs" style={{ background: "#143B5E", color: "white" }}>
                  <tr><th className="p-2.5 text-left font-semibold">Pedido</th><th className="p-2.5 font-semibold">Estado</th><th className="p-2.5 font-semibold">Pago</th><th className="p-2.5 text-right font-semibold">Total</th><th className="p-2.5 font-semibold">Fecha</th></tr>
                </thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id} className="border-t hover:bg-[#f1f5f9]" style={{ borderColor: "#f1f5f9" }}>
                      <td className="p-2.5"><span className="font-semibold" style={{ color: "#030616" }}>{p.id}</span> <span style={{ color: "#75818c" }} className="text-xs">· M{p.mesa}</span></td>
                      <td className="p-2.5 text-center"><span className="text-xs font-semibold px-2 py-1 rounded-full" style={{ background: "#e4f1fa", color: "#143B5E", border: "1px solid #cbd5e1" }}>{p.estado}</span></td>
                      <td className="p-2.5 text-center text-xs capitalize" style={{ color: "#45556c" }}>{p.medioPago || "—"}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums" style={{ color: "#143B5E" }}>{formatCOP(p.total)}</td>
                      <td className="p-2.5 text-xs" style={{ color: "#56657a" }}>{formatDate(p.createdAt)}</td>
                    </tr>
                  ))}
                  {filtrados.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-sm" style={{ color: "#75818c" }}>Sin datos para <b>{filtro}</b></td></tr>}
                </tbody>
                {filtrados.length > 0 && (
                  <tfoot className="sticky bottom-0 font-semibold" style={{ background: "#f8fafc", borderTop: "1px solid #e3e8ef" }}>
                    <tr><td colSpan={3} className="p-2.5 text-right text-xs" style={{ color: "#143B5E" }}>TOTAL PAGADO</td><td className="p-2.5 text-right tabular-nums" style={{ color: "#143B5E" }}>{formatCOP(ventas)}</td><td></td></tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <div className="rounded-xl bg-white border shadow-sm overflow-hidden" style={{ borderColor: "#e3e8ef" }}>
            <div className="px-4 py-3 flex items-center justify-between border-b" style={{ borderColor: "#f1f5f9", background: "#f8fafc" }}>
              <p className="text-sm font-semibold" style={{ color: "#143B5E" }}>Facturas <span className="font-normal" style={{ color: "#75818c" }}>· últimas {facturasVisibles.length} de {facturasFiltradas.length}</span></p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="h-7 text-xs rounded-md" onClick={exportCSVFacturas}>CSV</Button>
              {facturasFiltradas.length > 4 && (
              <Button size="sm" variant="outline" className="h-7 text-xs rounded-md border-[#FFD8B5] text-[#9A3412]" onClick={()=>setVerTodasFacturas(!verTodasFacturas)}>{verTodasFacturas ? "Ver menos" : `Ver todas (${facturasFiltradas.length})`}</Button>
            )}
              </div>
            </div>
            <div className="p-3 grid grid-cols-2 gap-2">
              {facturasVisibles.length===0 && <p className="col-span-2 text-sm text-center py-6" style={{ color: "#75818c" }}>Cobra en Caja para generar facturas.</p>}
              {facturasVisibles.map((f)=>(
                <div key={f.id} className="flex justify-between items-center border rounded-lg p-3 hover:bg-[#f8fafc]" style={{ borderColor: "#e3e8ef", background: "white" }}>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: "#030616" }}>{f.consecutivo} <span className="font-normal" style={{ color: "#75818c" }}>· M{f.numeroMesa}</span></p>
                    <p className="text-xs truncate" style={{ color: "#56657a" }}>{formatDate(f.createdAt)} · <span className="capitalize">{f.medioPago}</span> · {formatCOP(f.total)}</p>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 text-xs rounded-md shrink-0 ml-2" onClick={()=>{ setFacturaSel(f.id); setTimeout(()=>printElement("print-factura", paper),150); }}>Reimprimir</Button>
                </div>
              ))}
              {facturaSel && facturas.find((f)=>f.id===facturaSel) && <div className="hidden print:block"><FacturaPrint factura={facturas.find((f)=>f.id===facturaSel)!} paper={paper} /></div>}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl bg-white border shadow-sm p-4" style={{ borderColor: "#e3e8ef" }}>
            <p className="text-sm font-semibold" style={{ color: "#143B5E" }}>Top productos <span className="font-normal" style={{ color: "#75818c" }}>· pagados</span></p>
            <div className="mt-3 space-y-3">
              {topProductos.length === 0 ? <p className="text-sm" style={{ color: "#75818c" }}>Sin ventas aún</p> : topProductos.map((t,i)=>(
                <div key={t.nombre} className="space-y-1">
                  <div className="flex justify-between items-center gap-2">
                    <div className="flex items-center gap-2 min-w-0"><span className="h-6 w-6 rounded-full grid place-items-center text-xs font-bold text-white shrink-0" style={{ background: "#FF6B00" }}>{i+1}</span><span className="text-sm font-medium truncate" style={{ color: "#030616" }}>{t.nombre}</span></div>
                    <span className="text-xs font-semibold tabular-nums" style={{ color: "#143B5E" }}>{t.qty} uds</span>
                  </div>
                  <div className="h-2 rounded-full" style={{ background: "#f1f5f9" }}><div className="h-full rounded-full" style={{ width: `${(t.qty/maxTopQty)*100}%`, background: "#FF6B00" }} /></div>
                  <div className="flex justify-between text-xs" style={{ color: "#75818c" }}><span>{formatCOP(t.total)}</span><span>{t.qty} uds</span></div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border p-4" style={{ background: "white", borderColor: "#e3e8ef", borderTop: "3px solid #FF6B00" }}>
            <p className="text-xs font-semibold tracking-wide" style={{ color: "#75818c" }}>CIERRE {filtro.toUpperCase()}</p>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><span style={{ color: "#45556c" }}>Ventas brutas</span><span className="font-semibold tabular-nums" style={{ color: "#143B5E" }}>{formatCOP(ventas)}</span></div>
              <div className="flex justify-between"><span style={{ color: "#45556c" }}>Efectivo</span><span className="tabular-nums" style={{ color: "#1b2530" }}>{formatCOP(efectivo)}</span></div>
              <div className="flex justify-between"><span style={{ color: "#45556c" }}>Transferencia</span><span className="tabular-nums" style={{ color: "#1b2530" }}>{formatCOP(transferencia)}</span></div>
              <div className="border-t pt-3 flex justify-between text-base" style={{ borderColor: "#e3e8ef" }}><span className="font-semibold" style={{ color: "#143B5E" }}>Neto caja</span><span className="font-bold tabular-nums text-lg" style={{ color: "#FF6B00" }}>{formatCOP(ventas)}</span></div>
              <div className="flex justify-between text-xs" style={{ color: "#75818c" }}><span>Facturas</span><span>{facturasFiltradas.length} · {formatCOP(totalFacturas)}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
