"use client";

const KEY = "gigi_voz_activa";

export function isVozActiva(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v === null) return true; // activa por defecto
    return v === "1";
  } catch {
    return true;
  }
}
export function setVozActiva(v: boolean) {
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
}

export function hablar(texto: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (!isVozActiva()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-CO";
    u.rate = 1;
    u.pitch = 1;
    // intenta voz española si existe
    const voces = window.speechSynthesis.getVoices();
    const es = voces.find((v) => v.lang.toLowerCase().startsWith("es"));
    if (es) u.voice = es;
    window.speechSynthesis.speak(u);
  } catch {}
}

// Precarga voces en algunos navegadores
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}
