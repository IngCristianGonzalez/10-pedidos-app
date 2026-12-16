"use client";
import { useEffect, useState } from "react";
import { useHorario, countdownParts, horarioResumen } from "@/lib/horario";

/** Baja al menú en la misma página si existe; si no (inicio/login), va al menú público. */
function irAlMenu(onLocal?: () => void) {
  const el = document.getElementById("menu");
  if (el) {
    onLocal?.();
    setTimeout(() => el.scrollIntoView({ behavior: "smooth" }), 50);
  } else {
    window.location.href = "/m/1";
  }
  return el;
}

export function HorarioBanner() {
  const { isOpen, nextOpen, horarios, cerradoTemporal, mensajeCerrado } = useHorario();
  const [now, setNow] = useState(new Date());
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { setDismissed(false); }, [isOpen]);

  if (isOpen) {
    return (
      <div className="bg-[#0A0A0A] text-white px-4 py-2 flex items-center justify-between text-xs">
        <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />Abierto</span>
        <span className="text-white/60 hidden sm:inline">{horarioResumen(horarios)}</span>
        <button type="button" onClick={() => irAlMenu()} className="bg-[#FF6B00] px-4 py-1.5 rounded-full font-bold text-white">Ver menú</button>
      </div>
    );
  }

  const target = nextOpen;
  const parts = target ? countdownParts(target, now) : null;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  // toLocaleString (no toLocaleDateString) para que hora/minuto no se pierdan según navegador.
  const diaStr = target
    ? target.toLocaleString("es-CO", { weekday: "long", hour: "2-digit", minute: "2-digit" })
    : "";
  const horaExacta = target
    ? target.toLocaleString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true })
    : "";

  if (dismissed) {
    return (
      <div className="bg-[#FF6B00] text-white px-4 py-2 flex items-center justify-between text-xs">
        <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-white animate-pulse" />Cerrado {diaStr && `abre ${diaStr}`}</span>
        <button onClick={() => setDismissed(false)} className="bg-black text-white px-3 py-1 rounded-full font-bold">Ver cartel</button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" aria-hidden onClick={() => setDismissed(true)} />
      <div className="relative w-full max-w-md rounded-[20px] bg-white shadow-2xl border border-black/10 overflow-hidden text-center">
        <div className="bg-[#0A0A0A] px-5 py-4 flex items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-10 h-10 rounded-xl object-cover border border-white/20" />
          <div className="text-left">
            <p className="text-white font-black leading-none">Gigi Papas</p>
            <p className="text-white/60 text-[11px] tracking-widest uppercase">Comidas Rapidas</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-2 bg-[#FF6B00] text-white px-3 py-1 rounded-full text-xs font-black tracking-widest uppercase">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> Cerrado
          </span>
        </div>
        <div className="px-6 pt-6 pb-6">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A0A0A]">Estamos cerrados</h2>
          <p className="text-sm text-zinc-600 mt-2">{cerradoTemporal ? mensajeCerrado : target ? `Abrimos el ${diaStr} (${horaExacta}).` : "Hoy no hay servicio. Revisa el horario semanal."}</p>
          {parts && (
            <div className="mt-4 bg-black rounded-2xl px-4 py-3 w-full">
              <span className="text-xs tracking-widest text-white/60">ABRIMOS EN</span>
              <div className="flex justify-center gap-2 mt-1">
                {[
                  { v: String(parts.d), l: "DÍAS" },
                  { v: pad2(parts.h), l: "HORAS" },
                  { v: pad2(parts.m), l: "MIN" },
                  { v: pad2(parts.s), l: "SEG" },
                ].map((b) => (
                  <div key={b.l} className="bg-white/10 rounded-xl px-2.5 py-1.5 min-w-[56px]">
                    <p className="font-mono font-black text-xl tabular-nums text-[#FF6B00]">{b.v}</p>
                    <p className="text-[10px] tracking-widest text-white/50">{b.l}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="text-xs text-zinc-400 mt-4">{horarioResumen(horarios)}</p>
          <button onClick={() => irAlMenu(() => setDismissed(true))} className="inline-block mt-5 bg-[#FF6B00] text-white px-6 py-2.5 rounded-full font-bold hover:bg-[#E55F00] transition w-full">Ver menú abajo</button>
        </div>
      </div>
    </div>
  );
}
