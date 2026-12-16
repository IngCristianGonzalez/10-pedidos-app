"use client";
import { useCallback, useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "./supabase";

export type DatosTransferencia = {
  titular: string;
  nequi: string;
  bancolombia: string;
  mensaje: string;
  qrImage: string; // URL pública Supabase Storage, dataURL local o "" (sin QR)
  whatsapp: string; // Número que recibe pedidos por WhatsApp (ej. 3001234567). "" = usa nequi.
};

export const TRANSFERENCIA_DEFAULT: DatosTransferencia = {
  titular: "Gigi Papas",
  nequi: "3023860980",
  bancolombia: "Ahorros 123-456789-00",
  mensaje: "Escanea el QR o transfiere al Nequi, envía el comprobante por WhatsApp y pulsa “Ya pagué”. Tu pedido pasa directo a preparación.",
  qrImage: "",
  whatsapp: "3234398378",
};

const KEY = "gigi_transferencia_datos";

// Fallback local (navegador) cuando Supabase no está configurado
export function getDatosTransferencia(): DatosTransferencia {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      // Migración: si guardó antes sin whatsapp, usa el número por defecto (323...), no el Nequi
      if (!p.whatsapp) p.whatsapp = TRANSFERENCIA_DEFAULT.whatsapp;
      return { ...TRANSFERENCIA_DEFAULT, ...p };
    }
  } catch {}
  return TRANSFERENCIA_DEFAULT;
}

export function saveDatosTransferencia(d: DatosTransferencia) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {}
}

type NegocioRow = {
  titular: string | null;
  nequi: string | null;
  bancolombia: string | null;
  mensaje: string | null;
  qr_image: string | null;
  whatsapp: string | null;
};

function rowADatos(row: NegocioRow): DatosTransferencia {
  const nequi = row.nequi || TRANSFERENCIA_DEFAULT.nequi;
  return {
    titular: row.titular || TRANSFERENCIA_DEFAULT.titular,
    nequi,
    bancolombia: row.bancolombia ?? TRANSFERENCIA_DEFAULT.bancolombia,
    mensaje: row.mensaje || TRANSFERENCIA_DEFAULT.mensaje,
    qrImage: row.qr_image || "",
    // Si la BD aún no tiene whatsapp, usa el número por defecto (323...), NO el Nequi
    whatsapp: row.whatsapp || TRANSFERENCIA_DEFAULT.whatsapp,
  };
}

// Config compartida: Supabase (todos los dispositivos) con fallback a localStorage
export function useNegocioConfig() {
  const [datos, setDatos] = useState<DatosTransferencia>(TRANSFERENCIA_DEFAULT);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const sb = getSupabase();
      if (sb && isSupabaseConfigured) {
        try {
          const { data, error } = await sb.from("negocio_config").select("*").eq("id", "gigi").maybeSingle();
          if (!cancel && !error && data) {
            setDatos(rowADatos(data as NegocioRow));
            setCargando(false);
            return;
          }
        } catch {}
      }
      if (!cancel) {
        setDatos(getDatosTransferencia());
        setCargando(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  const guardar = useCallback(async (d: DatosTransferencia) => {
    setDatos(d);
    saveDatosTransferencia(d);
    try {
      const res = await fetch("/api/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: "transferencia", datos: d }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) console.error("[API] guardar transferencia:", json?.error || res.status);
    } catch (e) {
      console.error("[API] guardar transferencia:", e);
    }
  }, []);

  return { datos, setDatos, guardar, cargando };
}

// Sube el QR al Storage compartido vía servidor (service_role) y devuelve la URL pública.
// Si el servidor no está configurado, devuelve dataURL local (solo visible en ese navegador).
export async function subirQRNegocio(file: File): Promise<string> {
  const form = new FormData();
  form.append("qr", file);
  try {
    const res = await fetch("/api/config/qr", { method: "POST", body: form });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok && json?.data?.url) return json.data.url as string;
    console.error("[API] subir QR:", json?.error || res.status);
  } catch (e) {
    console.error("[API] subir QR:", e);
  }
  // Fallback local: comprime a dataURL
  const dataUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = dataUrl;
  });
  const max = 640;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
