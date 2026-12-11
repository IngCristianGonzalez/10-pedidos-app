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

export function desbloquearVoz() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    // utterance silencioso para desbloquear autoplay (requiere gesto del usuario)
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
  } catch {}
}

export function hablar(texto: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    console.warn("[voz] speechSynthesis no disponible");
    return;
  }
  if (!isVozActiva()) return;
  try {
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    // Chrome en Linux puede tener lista de voces vacía al inicio
    const voces = window.speechSynthesis.getVoices();
    if (voces.length === 0) {
      // espera a que carguen y reintenta
      setTimeout(() => hablar(texto), 400);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-CO";
    u.rate = 0.82;
    u.pitch = 0.92;
    u.volume = 1;
    const es = voces.find((v) => v.lang.toLowerCase().startsWith("es"));
    if (es) u.voice = es;
    u.onerror = (e) => console.error("[voz] utterance error", e);
    window.speechSynthesis.speak(u);
    // Chrome bug: a veces queda paused justo después de speak
    setTimeout(() => { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); }, 150);
  } catch (e) {
    console.error("[voz] hablar failed", e);
  }
}

// Precarga voces
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
  const h = () => window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = h;
  // desbloqueo en primer gesto
  const unlock = () => {
    desbloquearVoz();
    window.removeEventListener("click", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("click", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}
