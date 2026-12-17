"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { USUARIOS_MOCK, useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input, Label, PasswordInput } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { HorarioBanner } from "@/components/horario-banner";
import type { Rol } from "@/types";

const LAST_EMAIL_KEY = "gigi_last_email";

/** Cada rol entra a su pantalla: cocina y caja no pasan por Pedidos. */
function destinoPorRol(rol?: Rol): string {
  if (rol === "cocina") return "/cocina";
  if (rol === "caja") return "/caja";
  return "/pedidos";
}

export default function LoginPage() {
  const { login, pending2FA, verify2FAAndLogin } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recordar, setRecordar] = useState(true);
  const [error, setError] = useState("");
  const [capsLock, setCapsLock] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch {}
  }, []);

  const verificarCaps = (e: React.KeyboardEvent) => {
    try { setCapsLock(e.getModifierState?.("CapsLock") ?? false); } catch { setCapsLock(false); }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (entrando) return;
    const correo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { setError("Escribe un correo válido, ej: caja@gigipapas.com"); return; }
    if (!password) { setError("Escribe tu contraseña"); return; }
    setError("");
    setEntrando(true);
    try {
      if (recordar) localStorage.setItem(LAST_EMAIL_KEY, correo);
      else localStorage.removeItem(LAST_EMAIL_KEY);
    } catch {}
    // Pequeña espera solo para evitar doble envío y mostrar el estado; el login es local.
    setTimeout(() => {
      const res = login(correo, password);
      if (res.ok) {
        const rol = USUARIOS_MOCK.find((u) => u.email.toLowerCase() === correo)?.rol;
        router.push(destinoPorRol(rol));
      } else if (res.need2FA) {
        setError("");
        setEntrando(false);
      } else {
        setError(res.error ?? "Error al iniciar sesión");
        setEntrando(false);
      }
    }, 350);
  };

  const handleVerify = (codigo: string) => {
    const limpio = codigo.replace(/\D/g, "").slice(0, 6);
    setCode(limpio);
    if (limpio.length < 6) return;
    if (verify2FAAndLogin(limpio)) router.push(destinoPorRol(pending2FA?.rol));
    else setError("Código 2FA incorrecto o expirado");
  };

  if (pending2FA) {
    return (
      <div className="min-h-screen bg-black flex flex-col">
        <HorarioBanner />
        <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-20 h-20 mx-auto rounded-full border-4 border-white object-cover" />
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#FF6B00]">Gigi Papas</h1>
            <p className="text-white/70 text-sm tracking-widest">COMIDAS RAPIDAS</p>
          </div>
          <Card>
            <CardHeader>
              <h2 className="font-semibold tracking-tight text-lg">Verificación en dos pasos</h2>
              <p className="text-sm text-zinc-500">Admin ingresa el código de 6 dígitos</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => { e.preventDefault(); handleVerify(code); }} className="space-y-4">
                <div>
                  <Label>Código 2FA</Label>
                  <Input value={code} onChange={(e) => handleVerify(e.target.value)} placeholder="123456" maxLength={6} autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" aria-label="Código de verificación de 6 dígitos" />
                  <p className="text-xs text-zinc-400 mt-1">Abre tu app autenticadora (Google Authenticator / Authy) o ve a Mi cuenta para ver el código. Se verifica solo al completar los 6 dígitos.</p>
                </div>
                {error && <p role="alert" className="text-sm text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}
                <Button type="submit" className="w-full" disabled={code.length < 6}>Verificar y entrar</Button>
                <Button type="button" variant="outline" className="w-full" onClick={() => window.location.reload()}>Cancelar</Button>
              </form>
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <HorarioBanner />
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
        <div className="text-center mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-gigi.jpeg" alt="Gigi Papas" className="w-20 h-20 mx-auto rounded-full border-4 border-white object-cover" />
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#FF6B00]">Gigi Papas</h1>
          <p className="text-white/70 text-sm tracking-widest">COMIDAS RAPIDAS</p>
        </div>

        <Card>
          <CardHeader>
            <h2 className="font-semibold tracking-tight text-lg">Iniciar sesion</h2>
            <p className="text-sm text-zinc-500">Cocina entra a Cocina, Caja a Caja y Admin/Mesero a Pedidos.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <div>
                <Label htmlFor="login-email">Email</Label>
                <Input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="username" inputMode="email" autoFocus={!email} required aria-invalid={!!error} />
              </div>
              <div>
                <Label htmlFor="login-pass">Contraseña</Label>
                <PasswordInput id="login-pass" value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={verificarCaps} onKeyDown={verificarCaps} placeholder="••••••" autoComplete="current-password" required />
                {capsLock && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1">Bloq Mayús está activado: la contraseña puede salir con mayúsculas.</p>}
              </div>
              <label className="flex items-center gap-2 text-sm text-zinc-600 cursor-pointer select-none">
                <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="accent-[#FF6B00] h-4 w-4" />
                Recordar mi correo en este dispositivo
              </label>
              {error && <p role="alert" className="text-sm text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}
              <Button type="submit" className="w-full" disabled={entrando || !email.trim() || !password}>
                {entrando ? "Entrando..." : "Entrar"}
              </Button>
            </form>

            <div className="mt-5 border-t pt-4 space-y-2 text-center">
              <p className="text-sm text-zinc-500">¿Vienes a pedir, no a trabajar?</p>
              <Link href="/llevar" className="inline-flex w-full items-center justify-center gap-2 bg-[#25D366] hover:brightness-95 text-white px-4 py-2.5 rounded-xl font-bold text-sm">
                Pedir para llevar
              </Link>
              <Link href="/" className="inline-block text-xs text-zinc-400 hover:text-zinc-600 underline">Volver al inicio</Link>
            </div>

            <p className="text-xs text-center text-zinc-400 mt-4">Gigi Papas Comidas Rapidas</p>
          </CardContent>
        </Card>
        </div>
      </div>
    </div>
  );
}
