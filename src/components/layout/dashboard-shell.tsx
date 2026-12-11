"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Rol } from "@/types";
import { useState, useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { hablar, isVozActiva, setVozActiva, desbloquearVoz, getVocesEsp, getVozElegida, setVozElegida } from "@/lib/voz";

const ICONS: Record<string, React.ReactNode> = {
  Mesas: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="10" width="18" height="8" rx="1"/><path d="M7 18v2M17 18v2M3 14h18"/></svg>
  ),
  Pedidos: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M9 5h6"/><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 12h6M9 16h6"/></svg>
  ),
  Cocina: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 13a3 3 0 1 0 3-3 3 3 0 0 0-3 3Z"/><path d="M12 10a3 3 0 1 0 3 3 3 3 0 0 0-3-3Z"/><path d="M18 13a3 3 0 1 1-3-3 3 3 0 0 1 3 3Z"/><path d="M8 16c1.5 2 5.5 2 8 0"/></svg>
  ),
  Caja: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M7 11h10M9 15h6"/><circle cx="12" cy="15" r="1" fill="currentColor" stroke="none"/></svg>
  ),
  Productos: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M12 2 3 7v10l9 5 9-5V7Z"/><path d="M12 22V12"/><path d="M3 7 12 12 21 7"/></svg>
  ),
  Reportes: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M3 3v18h18"/><path d="M7 16V10"/><path d="M12 16V7"/><path d="M17 16v-4"/></svg>
  ),
  "Mi cuenta": (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
  ),
};

const NAV: { href: string; label: string; roles: Rol[] }[] = [
  { href: "/mesas", label: "Mesas", roles: ["admin", "mesero"] },
  { href: "/pedidos", label: "Pedidos", roles: ["admin", "mesero"] },
  { href: "/cocina", label: "Cocina", roles: ["admin", "cocina"] },
  { href: "/caja", label: "Caja", roles: ["admin", "caja"] },
  { href: "/productos", label: "Productos", roles: ["admin"] },
  { href: "/reportes", label: "Reportes", roles: ["admin", "caja"] },
  { href: "/cuenta", label: "Mi cuenta", roles: ["admin", "mesero", "cocina", "caja"] },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pedidos } = useStore();
  const [vozOn, setVozOn] = useState(true);
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>([]);
  const [vozUri, setVozUri] = useState<string | null>(null);
  const [toastVoz, setToastVoz] = useState<string | null>(null);
  const prevPedidosRef = useRef<Map<string, string>>(new Map());
  const hydradoRef = useRef(false);

  useEffect(() => { setVozOn(isVozActiva()); setVozUri(getVozElegida()); const load = () => setVoces(getVocesEsp()); load(); window.speechSynthesis?.addEventListener("voiceschanged", load); return () => window.speechSynthesis?.removeEventListener("voiceschanged", load); }, []);
  // Notificaciones por voz + banner visual: pendiente y listo
  useEffect(() => {
    if (!hydradoRef.current) {
      prevPedidosRef.current = new Map(pedidos.map((p) => [p.id, p.estado]));
      hydradoRef.current = true;
      return;
    }
    for (const p of pedidos) {
      const prev = prevPedidosRef.current.get(p.id);
      let msg: string | null = null;
      if (!prev && p.estado === "pendiente") msg = `Pedido pendiente... mesa ${p.mesa}`;
      else if (prev && prev !== p.estado) {
        if (p.estado === "pendiente") msg = `Pedido pendiente... mesa ${p.mesa}`;
        else if (p.estado === "listo") msg = `Pedido listo... mesa ${p.mesa}, ... saliendo de cocina`;
      }
      if (msg) {
        hablar(msg);
        setToastVoz(msg);
        setTimeout(() => setToastVoz((cur) => (cur === msg ? null : cur)), 4000);
        // beep de respaldo si la voz falla (AudioContext)
        try {
          const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
          const o = ctx.createOscillator(); const g = ctx.createGain();
          o.type = "sine"; o.frequency.value = p.estado === "listo" ? 880 : 660;
          o.connect(g); g.connect(ctx.destination);
          g.gain.value = 0.12; o.start(); setTimeout(() => { o.stop(); ctx.close(); }, 220);
        } catch {}
      }
    }
    prevPedidosRef.current = new Map(pedidos.map((p) => [p.id, p.estado]));
  }, [pedidos]);

  if (!user) return <div className="p-8 text-center">Cargando...</div>;

  const filtered = NAV.filter((n) => n.roles.includes(user.rol) || user.rol === "admin");

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-[#fbfbfd] flex">
      {/* Sidebar desktop - negro sólido */}
      <aside className="hidden md:flex w-64 flex-col bg-black text-white border-r border-white/10">
        <div className="p-5 flex items-center gap-3 border-b border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-10 h-10 rounded-xl object-cover border border-white/20" />
          <div>
            <p className="font-semibold leading-none tracking-tight text-white">Gigi Papas</p>
            <p className="text-[11px] tracking-wide text-white/60 uppercase">Comidas Rapidas</p>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {filtered.map((n) => {
            const active = pathname === n.href || pathname?.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition duration-100 active:scale-[0.98] ${active ? "bg-[#FF6B00] text-white shadow-sm" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
              >
                <span className={active ? "text-white" : "text-white/60"}>{ICONS[n.label]}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-white/10 space-y-2">
          <p className="text-sm font-medium tracking-tight">{user.nombre}</p>
          <p className="text-xs text-white/50 capitalize tracking-wide">{user.rol} • {user.email}</p>
          <button
            onClick={() => { const v = !vozOn; setVozOn(v); setVozActiva(v); desbloquearVoz(); if (v) setTimeout(()=>hablar(`Voz activada, mesa uno prueba`), 200); }}
            className={`w-full flex items-center justify-center gap-2 text-xs font-bold rounded-xl px-3 py-2 border ${vozOn ? "bg-[#FF6B00] text-white border-[#FF6B00]" : "bg-white/10 text-white border-white/10"}`}
            title="Activa lectura en voz alta de pedidos"
          >
            <span aria-hidden>{vozOn ? "🔊" : "🔇"}</span> {vozOn ? "Voz: Pedidos" : "Voz apagada"}
          </button>
          {vozOn && voces.length > 0 && (
            <select
              value={vozUri || ""}
              onChange={(e) => { const v = e.target.value; setVozUri(v || null); if (v) setVozElegida(v); else localStorage.removeItem("gigi_voz_vozuri"); desbloquearVoz(); setTimeout(()=>hablar("Pedido pendiente mesa uno, prueba de voz"), 150); }}
              className="w-full bg-white/10 text-white text-xs rounded-xl px-2 py-2 border border-white/10"
            >
              <option value="" className="text-black">Voz automática (es)</option>
              {voces.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI} className="text-black">{v.name} — {v.lang}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => { desbloquearVoz(); hablar("Pedido pendiente... mesa uno, prueba de voz"); }}
            className="w-full text-[11px] text-white/60 hover:text-white underline"
          >Probar voz</button>
          <Button variant="ghost" size="sm" className="w-full bg-white/10 text-white hover:bg-white/15 border border-white/10" onClick={handleLogout}>
            Cerrar sesion
          </Button>
        </div>
      </aside>

      {/* Mobile + content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden bg-black text-white p-3 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <button onClick={() => setOpen(!open)} className="p-2 rounded-xl bg-white/10 active:scale-95 transition">Menu</button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-7 h-7 rounded-lg object-cover" />
            <span className="font-semibold tracking-tight text-white">Gigi Papas</span>
          </div>
          <span className="text-xs bg-[#FF6B00] px-2 py-1 rounded-full capitalize tracking-wide">{user.rol}</span>
        </header>
        {open && (
          <div className="md:hidden bg-[#0a0a0a] text-white p-3 space-y-1 border-t border-white/10">
            {filtered.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/10">
                <span className="text-white/70">{ICONS[n.label]}</span>
                {n.label}
              </Link>
            ))}
            <button onClick={handleLogout} className="w-full text-left px-3 py-2 rounded-xl bg-white/10 mt-2 text-sm">Cerrar sesion {user.nombre}</button>
          </div>
        )}
        {toastVoz && (
          <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-black text-white px-4 py-2 rounded-full text-sm font-bold shadow-lg border border-white/20 flex items-center gap-2">
            <span aria-hidden>🔔</span> {toastVoz}
          </div>
        )}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">{children}</main>
        <footer className="p-4 text-center text-xs tracking-wide text-zinc-500 border-t bg-white/70 backdrop-blur">
          Gigi Papas Comidas Rapidas
        </footer>
      </div>
    </div>
  );
}
