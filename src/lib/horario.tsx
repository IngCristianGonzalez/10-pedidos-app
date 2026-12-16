"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "./supabase";

export type DiaHorario = { dia: number; abre: string; cierra: string; activo: boolean }; // dia 0=Dom
const STORAGE_HORARIO = "gigi_horario";

const DEFAULT_HORARIO: DiaHorario[] = [
  { dia: 0, abre: "18:00", cierra: "23:00", activo: true }, // Dom
  { dia: 1, abre: "18:00", cierra: "23:00", activo: false },
  { dia: 2, abre: "18:00", cierra: "23:00", activo: false },
  { dia: 3, abre: "18:00", cierra: "23:00", activo: false },
  { dia: 4, abre: "18:00", cierra: "23:00", activo: false },
  { dia: 5, abre: "18:00", cierra: "22:30", activo: true }, // Vie
  { dia: 6, abre: "18:00", cierra: "23:00", activo: true }, // Sab
];

type HorarioConfig = { horarios: DiaHorario[]; cerradoTemporal: boolean; mensajeCerrado: string };

function save(cfg: HorarioConfig) {
  try {
    localStorage.setItem(STORAGE_HORARIO, JSON.stringify(cfg));
  } catch {}
}

// Config compartida en Supabase (todos los dispositivos). Fallback: localStorage.
async function loadShared(): Promise<HorarioConfig | null> {
  try {
    const sb = getSupabase();
    if (!sb || !isSupabaseConfigured) return null;
    const { data, error } = await sb.from("negocio_horario").select("*").eq("id", "gigi").maybeSingle();
    if (error || !data) return null;
    const row = data as { horarios: unknown; cerrado_temporal: boolean | null; mensaje_cerrado: string | null };
    if (!Array.isArray(row.horarios)) return null;
    return {
      horarios: row.horarios as DiaHorario[],
      cerradoTemporal: !!row.cerrado_temporal,
      mensajeCerrado: row.mensaje_cerrado ?? "",
    };
  } catch {
    return null;
  }
}

async function saveShared(cfg: HorarioConfig): Promise<{ ok: boolean; error?: string }> {
  // Escritura vía servidor (service_role). La key anónima es solo-lectura.
  try {
    const res = await fetch("/api/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipo: "horario",
        datos: { horarios: cfg.horarios, cerradoTemporal: cfg.cerradoTemporal, mensajeCerrado: cfg.mensajeCerrado },
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      const err = (json?.error as string) || `HTTP ${res.status}`;
      console.error("[API] negocio_horario:", err);
      return { ok: false, error: err };
    }
    return { ok: true };
  } catch (e) {
    const err = (e as Error).message || "Error de red";
    console.error("[API] negocio_horario:", err);
    return { ok: false, error: err };
  }
}

function parseHM(s: string): number {
  // "18:00" -> minutos desde medianoche. Tolera "18", "18:30:00", espacios.
  const m = String(s || "").trim().match(/^(\d{1,2})(?::(\d{1,2}))?(?::\d{1,2})?$/);
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  if (h < 0 || h > 23 || min < 0 || min > 59) return NaN;
  return h * 60 + min;
}

export function isOpenNow(cfg: HorarioConfig, now = new Date()): boolean {
  if (cfg.cerradoTemporal) return false;
  const mins = now.getHours() * 60 + now.getMinutes();

  // 1) Horario de hoy (incluye trasnoche: cierra <= abre => sigue abierto hasta el día siguiente)
  const h = cfg.horarios.find((x) => x.dia === now.getDay());
  if (h?.activo) {
    const openMins = parseHM(h.abre);
    const closeMins = parseHM(h.cierra);
    if (!Number.isNaN(openMins) && !Number.isNaN(closeMins)) {
      if (closeMins > openMins) {
        if (mins >= openMins && mins < closeMins) return true;
      } else if (closeMins < openMins) {
        // Cruza medianoche: hoy desde abre hasta 24:00
        if (mins >= openMins) return true;
      } else {
        // abre == cierra => abierto 24h
        return true;
      }
    }
  }

  // 2) Trasnoche del día anterior: si ayer cerró después de medianoche y aún no pasa esa hora
  const prev = new Date(now);
  prev.setDate(now.getDate() - 1);
  const hp = cfg.horarios.find((x) => x.dia === prev.getDay());
  if (hp?.activo) {
    const openMins = parseHM(hp.abre);
    const closeMins = parseHM(hp.cierra);
    if (!Number.isNaN(openMins) && !Number.isNaN(closeMins) && closeMins < openMins) {
      if (mins < closeMins) return true;
    }
  }
  return false;
}

export function nextOpening(cfg: HorarioConfig, now = new Date()): Date | null {
  if (cfg.cerradoTemporal) {
    // Si está en cierre temporal no hay próxima apertura calculable
    return null;
  }
  if (isOpenNow(cfg, now)) return null;
  for (let i = 0; i < 8; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const h = cfg.horarios.find((x) => x.dia === d.getDay());
    if (!h || !h.activo) continue;
    const openMins = parseHM(h.abre);
    if (Number.isNaN(openMins)) continue;
    const open = new Date(d);
    open.setHours(Math.floor(openMins / 60), openMins % 60, 0, 0);
    if (i === 0) {
      if (now < open) return open;
      // Si ya pasó la apertura de hoy (o estamos en el tramo post-medianoche
      // del día anterior), seguir buscando desde mañana.
      continue;
    }
    return open;
  }
  return null;
}

export function countdownParts(target: Date, now = new Date()): { d: number; h: number; m: number; s: number } {
  const diff = Math.max(0, +target - +now);
  return {
    d: Math.floor(diff / 86400000),
    h: Math.floor((diff % 86400000) / 3600000),
    m: Math.floor((diff % 3600000) / 60000),
    s: Math.floor((diff % 60000) / 1000),
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function formatCountdown(target: Date, now = new Date()): string {
  const { d, h, m, s } = countdownParts(target, now);
  const hhmmss = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return d > 0 ? `${d}d ${hhmmss}` : hhmmss;
}

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

type Ctx = HorarioConfig & {
  updateHorarios: (h: DiaHorario[]) => Promise<{ ok: boolean; error?: string }>;
  setCerradoTemporal: (v: boolean) => Promise<{ ok: boolean; error?: string }>;
  setMensajeCerrado: (s: string) => Promise<{ ok: boolean; error?: string }>;
  isOpen: boolean;
  nextOpen: Date | null;
  saveError: string | null;
  now: Date;
};
const HorarioCtx = createContext<Ctx | null>(null);

export function HorarioProvider({ children }: { children: React.ReactNode }) {
  const [cfg, setCfg] = useState<HorarioConfig>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_HORARIO);
        if (raw) {
          const parsed = JSON.parse(raw);
          // Normaliza: garantiza 7 días aunque el storage viejo esté incompleto
          if (Array.isArray(parsed?.horarios)) return parsed as HorarioConfig;
        }
      } catch {}
    }
    return { horarios: DEFAULT_HORARIO, cerradoTemporal: false, mensajeCerrado: "Estamos cerrados temporalmente. Vuelve pronto." };
  });
  const [now, setNow] = useState(new Date());
  const [saveError, setSaveError] = useState<string | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;
  // Timestamp de la última edición local: el sync no debe pisarla antes de 90s,
  // porque saveShared (servidor) puede tardar o fallar y si no, el cambio se "revierte solo".
  const lastLocalSave = useRef(0);

  // Sincroniza con Supabase (fuente compartida). Solo aplica si cambió
  // y no hay una edición local reciente pendiente de subir.
  const syncShared = useCallback(async () => {
    if (Date.now() - lastLocalSave.current < 90000) return;
    const shared = await loadShared();
    if (shared && JSON.stringify(shared) !== JSON.stringify(cfgRef.current)) {
      save(shared);
      setCfg(shared);
    }
  }, []);

  useEffect(() => {
    syncShared();
    const id = setInterval(() => setNow(new Date()), 1000);
    const idSync = setInterval(syncShared, 30000);
    return () => {
      clearInterval(id);
      clearInterval(idSync);
    };
  }, [syncShared]);

  const persist = async (next: HorarioConfig) => {
    lastLocalSave.current = Date.now();
    setCfg(next);
    save(next);
    const r = await saveShared(next);
    if (!r.ok) {
      // No se pudo subir al servidor: queda guardado solo en este dispositivo.
      // No revertimos; avisamos para que el admin revise SUPABASE_SERVICE_ROLE_KEY en Render.
      setSaveError(r.error ?? "No se pudo sincronizar");
    } else {
      setSaveError(null);
    }
    return r;
  };

  const updateHorarios = (h: DiaHorario[]) => {
    // Normaliza horas vacías para no guardar "NaN"
    const norm = h.map((x) => ({ ...x, abre: x.abre || "18:00", cierra: x.cierra || "23:00" }));
    return persist({ ...cfgRef.current, horarios: norm });
  };
  const setCerradoTemporal = (v: boolean) => {
    return persist({ ...cfgRef.current, cerradoTemporal: v });
  };
  const setMensajeCerrado = (s: string) => {
    return persist({ ...cfgRef.current, mensajeCerrado: s });
  };

  return (
    <HorarioCtx.Provider
      value={{ ...cfg, updateHorarios, setCerradoTemporal, setMensajeCerrado, isOpen: isOpenNow(cfg, now), nextOpen: nextOpening(cfg, now), saveError, now }}
    >
      {children}
    </HorarioCtx.Provider>
  );
}

export function useHorario() {
  const ctx = useContext(HorarioCtx);
  if (!ctx) throw new Error("useHorario must be within HorarioProvider");
  return ctx;
}

export function horarioResumen(horarios: DiaHorario[]): string {
  const activos = horarios.filter((h) => h.activo);
  if (activos.length === 0) return "Cerrado";
  return activos.map((h) => `${DIAS[h.dia].slice(0, 3)}: ${h.abre}–${h.cierra}`).join(" · ");
}

export { DIAS };
