"use client";
import { useState, useEffect } from "react";
import { useAuth, generateTOTP } from "@/lib/auth";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, PasswordInput } from "@/components/ui/input";
import { QRCodeSVG } from "qrcode.react";
import { AlertModal, Modal } from "@/components/ui/modal";
import { useStore } from "@/lib/store";
import { useHorario, DIAS } from "@/lib/horario";
import { Textarea } from "@/components/ui/input";
import { useNegocioConfig } from "@/lib/transferencia";

export default function CuentaPage() {
  const { user, changePassword, verifyPassword, is2FAEnabled, get2FASecret, setup2FA, confirm2FA, disable2FA } = useAuth();
  const { conCarga } = useStore();
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [msg, setMsg] = useState<{ title: string; desc: string } | null>(null);
  const [error, setError] = useState("");
  // Borrado total (solo admin)
  const [showBorrar, setShowBorrar] = useState(false);
  const [passBorrar, setPassBorrar] = useState("");
  const [errorBorrar, setErrorBorrar] = useState("");
  const [borrando, setBorrando] = useState(false);

  // 2FA
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [liveCode, setLiveCode] = useState("");
  const enabled = user ? is2FAEnabled(user.id) : false;

  useEffect(() => {
    if (enabled) {
      const s = get2FASecret();
      if (s) {
        setSecret(s);
        const tick = () => setLiveCode(generateTOTP(s));
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
      }
    }
  }, [enabled, get2FASecret]);

  const handleBorrarTodo = async () => {
    setErrorBorrar("");
    if (!verifyPassword(passBorrar)) { setErrorBorrar("Contraseña incorrecta. Escribe la contraseña actual del administrador."); return; }
    setBorrando(true);
    const r = await conCarga("Borrando todos los datos...", async () => {
      try {
        const res = await fetch("/api/admin/limpiar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: passBorrar, confirmacion: "BORRAR TODO" }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) return { ok: false as const, error: json?.error || `Error ${res.status}` };
        return { ok: true as const, data: json.data as Record<string, number> };
      } catch (e) {
        return { ok: false as const, error: (e as Error).message || "Error de red" };
      }
    });
    setBorrando(false);
    if (!r.ok) { setErrorBorrar(`No se borraron los datos: ${r.error}`); return; }
    const c = r.data;
    setMsg({ title: "Datos eliminados", desc: `Se borraron ${c.pedidos ?? 0} pedidos, ${c.productos ?? 0} productos, ${c.facturas ?? 0} facturas y ${c.tickets_cocina ?? 0} tickets. La app se recargará.` });
    setShowBorrar(false);
    setPassBorrar("");
    setTimeout(() => window.location.reload(), 1200);
  };

  const handleChangePass = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPass !== confirmPass) { setError("La nueva contraseña no coincide"); return; }
    const res = changePassword(oldPass, newPass);
    if (!res.ok) setError(res.error ?? "Error");
    else {
      setMsg({ title: "Contraseña actualizada", desc: "Tu contraseña se cambió correctamente." });
      setOldPass(""); setNewPass(""); setConfirmPass("");
    }
  };

  const handleSetup = () => {
    const s = setup2FA();
    setSecret(s);
    setLiveCode(generateTOTP(s));
  };

  const handleConfirm = () => {
    if (!secret) return;
    const ok = confirm2FA(code);
    if (!ok) setError("Código incorrecto o expirado. Intenta con el código actual.");
    else {
      setMsg({ title: "2FA activado", desc: "Autenticación en dos pasos habilitada para admin. En el próximo login se pedirá el código." });
      setCode("");
    }
  };

  const handleDisable = () => {
    disable2FA();
    setMsg({ title: "2FA desactivado", desc: "Se deshabilitó la verificación en dos pasos." });
  };

  const horario = useHorario();
  const [localHorarios, setLocalHorarios] = useState(horario.horarios);
  useEffect(() => { setLocalHorarios(horario.horarios); }, [horario.horarios]);

  const { datos: datosT, setDatos: setDatosT, guardar: guardarNegocio } = useNegocioConfig();
  if (!user) return <p className="p-8 text-center">Cargando...</p>;

  const otpauth = secret ? `otpauth://totp/GigiPapas:${user.email}?secret=${secret}&issuer=GigiPapas` : "";

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-black tracking-tight">Mi cuenta <span className="text-[#FF6B00]">Gigi Papas</span></h1>
      <Card>
        <CardContent className="pt-6 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-gigi.jpeg" alt="Gigi" className="w-12 h-12 rounded-xl object-cover border" />
          <div>
            <p className="font-bold">{user.nombre}</p>
            <p className="text-sm text-zinc-500">{user.email} • <span className="capitalize">{user.rol}</span></p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[#FF6B00]/20">
        <CardHeader>
          <p className="font-bold">Cambiar contraseña</p>
          <p className="text-sm text-zinc-500">Actualiza tu contraseña.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePass} className="space-y-3">
            <div>
              <Label>Contraseña actual</Label>
              <PasswordInput value={oldPass} onChange={(e) => setOldPass(e.target.value)} placeholder="Actual" required autoComplete="current-password" />
            </div>
            <div>
              <Label>Nueva contraseña</Label>
              <PasswordInput value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Mínimo 4 caracteres" required autoComplete="new-password" />
            </div>
            <div>
              <Label>Confirmar nueva</Label>
              <PasswordInput value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} placeholder="Repite nueva" required autoComplete="new-password" />
            </div>
            {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded-xl">{error}</p>}
            <Button type="submit" className="w-full">Actualizar contraseña</Button>
          </form>
        </CardContent>
      </Card>

      {user.rol === "admin" ? (
        <Card className="border-black/10">
          <CardHeader>
            <p className="font-bold flex items-center gap-2">Autenticación en dos pasos <span className={`text-xs px-2 py-1 rounded-full border ${enabled ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-zinc-100 border-zinc-200 text-zinc-600"}`}>{enabled ? "Activado" : "Desactivado"}</span></p>
            <p className="text-sm text-zinc-500">Solo admin. Genera un código TOTP de 6 dígitos que cambia cada 30s. Compatible con Google Authenticator / Authy.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {!enabled ? (
              <>
                {!secret ? (
                  <Button onClick={handleSetup} className="w-full">Generar clave 2FA</Button>
                ) : (
                  <>
                    <div className="bg-zinc-50 rounded-xl p-4 space-y-3">
                      <p className="text-xs font-medium text-zinc-600">Escanea este QR en tu app autenticadora:</p>
                      <div className="flex justify-center bg-white p-3 rounded-xl border">
                        <QRCodeSVG value={otpauth} size={160} level="M" />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-zinc-500">Clave manual (si no escaneas):</p>
                        <p className="font-mono font-bold tracking-widest text-sm bg-black text-white inline-block px-3 py-1 rounded-lg mt-1">{secret}</p>
                      </div>
                      <div className="text-center pt-2">
                        <p className="text-xs text-zinc-500">Código actual (30s):</p>
                        <p className="font-mono font-black text-2xl tracking-widest text-[#FF6B00]">{generateTOTP(secret)}</p>
                      </div>
                    </div>
                    <div>
                      <Label>Confirma el código para activar</Label>
                      <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" maxLength={6} />
                      {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded-xl mt-2">{error}</p>}
                      <Button onClick={handleConfirm} className="w-full mt-2">Confirmar y activar 2FA</Button>
                      <p className="text-xs text-zinc-400 mt-2">Ingresa el código de 6 dígitos de tu app para verificar.</p>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-2">
                  <p className="text-sm font-bold text-emerald-800">2FA activo</p>
                  <p className="text-xs text-zinc-600">Código actual:</p>
                  <p className="font-mono font-black text-3xl tracking-widest text-[#FF6B00]">{liveCode}</p>
                  <p className="text-xs text-zinc-500">Cambia cada 30s úsalo en el login</p>
                  {secret && (
                    <div className="pt-2">
                      <p className="text-xs text-zinc-500">QR / clave:</p>
                      <div className="flex justify-center mt-2"><QRCodeSVG value={otpauth} size={120} /></div>
                      <p className="font-mono text-xs mt-2">{secret}</p>
                    </div>
                  )}
                </div>
                <Button variant="outline" onClick={handleDisable} className="w-full text-red-600 hover:bg-red-50">Desactivar 2FA</Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-zinc-50 border-dashed">
          <CardContent className="pt-6">
            <p className="text-sm text-zinc-500 text-center">La autenticación en dos pasos está disponible solo para el rol <b>admin</b>.</p>
          </CardContent>
        </Card>
      )}

      {user.rol === "admin" && (
        <Card className="border-orange-200 bg-orange-50/30">
          <CardHeader>
            <p className="font-black">
              Horarios de atención{" "}
              <span className={`text-xs px-2 py-1 rounded-full border ml-2 ${horario.isOpen ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"}`}>
                {horario.isOpen ? "● Abierto ahora" : "● Cerrado ahora"}
              </span>
            </p>
            <p className="text-sm text-zinc-500">Solo admin. Define cuándo el local está abierto. Si está cerrado se muestra cartel con contador y ver menú abajo.</p>
            <p className="text-xs text-zinc-400 mt-1">
              Hora del dispositivo: {horario.now.toLocaleString("es-CO", { weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              {horario.nextOpen && !horario.isOpen && (
                <> · abre {horario.nextOpen.toLocaleString("es-CO", { weekday: "long", hour: "2-digit", minute: "2-digit" })}</>
              )}
            </p>
            {horario.saveError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 mt-2">
                No se pudo sincronizar con los demás dispositivos ({horario.saveError}). Quedó guardado solo en este equipo. Revisa SUPABASE_SERVICE_ROLE_KEY en Render y la tabla negocio_horario.
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={horario.cerradoTemporal} onChange={async (e) => {
                const r = await horario.setCerradoTemporal(e.target.checked);
                if (!r.ok) setMsg({ title: "Guardado solo en este equipo", desc: `No se sincronizó: ${r.error}. Revisa la configuración del servidor.` });
              }} />
              Cerrado temporalmente
            </label>
            {horario.cerradoTemporal && (
              <div>
                <Label>Mensaje cerrado temporal</Label>
                <Textarea value={horario.mensajeCerrado} onChange={(e) => horario.setMensajeCerrado(e.target.value)} rows={2} />
              </div>
            )}
            <div className="space-y-2">
              {localHorarios.map((h) => (
                <div key={h.dia} className="flex items-center gap-2 bg-white border rounded-xl p-2">
                  <input type="checkbox" checked={h.activo} onChange={(e) => {
                    const next = localHorarios.map((x) => x.dia === h.dia ? { ...x, activo: e.target.checked } : x);
                    setLocalHorarios(next);
                  }} />
                  <span className="w-20 text-sm font-medium">{DIAS[h.dia].slice(0, 3)}</span>
                  <Input type="time" value={h.abre} onChange={(e) => {
                    const next = localHorarios.map((x) => x.dia === h.dia ? { ...x, abre: e.target.value } : x);
                    setLocalHorarios(next);
                  }} className="h-8" />
                  <span className="text-xs">a</span>
                  <Input type="time" value={h.cierra} onChange={(e) => {
                    const next = localHorarios.map((x) => x.dia === h.dia ? { ...x, cierra: e.target.value } : x);
                    setLocalHorarios(next);
                  }} className="h-8" />
                </div>
              ))}
            </div>
            <p className="text-[11px] text-zinc-400">Si cierra al día siguiente (ej. 18:00 → 02:00) el sistema lo cuenta como trasnoche y queda abierto pasada la medianoche.</p>
            <Button onClick={async () => {
              const r = await horario.updateHorarios(localHorarios);
              if (r.ok) setMsg({ title: "Horarios guardados", desc: "Se actualizaron los horarios en todos los dispositivos." });
              else setMsg({ title: "Guardado solo en este equipo", desc: `No se sincronizó: ${r.error}. Revisa SUPABASE_SERVICE_ROLE_KEY en Render y la tabla negocio_horario.` });
            }} className="w-full">Guardar horarios</Button>
          </CardContent>
        </Card>
      )}

      {user.rol === "admin" && (
        <Card className="border-[#25D366]/40 bg-[#25D366]/5">
          <CardHeader>
            <p className="font-black">WhatsApp que recibe pedidos</p>
            <p className="text-sm text-zinc-500">A este número llegan los pedidos para llevar y de mesa. El pago es siempre en efectivo (en caja o contraentrega).</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>WhatsApp que recibe pedidos (llevar + mesas)</Label>
              <Input value={datosT.whatsapp} onChange={(e) => setDatosT({ ...datosT, whatsapp: e.target.value.replace(/\D/g, "") })} placeholder="3001234567" inputMode="tel" />
            </div>
            <Button onClick={async () => { await guardarNegocio(datosT); setMsg({ title: "Datos guardados", desc: "Este WhatsApp recibirá los pedidos para llevar y de mesa." }); }} className="w-full">Guardar WhatsApp</Button>
          </CardContent>
        </Card>
      )}

      {user.rol === "admin" && (
        <Card className="border-red-300 bg-red-50/40">
          <CardHeader>
            <p className="font-black text-red-700">Zona de peligro — Borrar todos los datos</p>
            <p className="text-sm text-zinc-600">Elimina <b>todos los pedidos, productos, facturas y tickets</b> de la base de datos. Las mesas quedan disponibles. Esta acción <b>no se puede deshacer</b>.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              className="w-full bg-red-600 hover:bg-red-700 text-white"
              onClick={() => { setPassBorrar(""); setErrorBorrar(""); setShowBorrar(true); }}
            >
              Borrar todos los datos...
            </Button>
          </CardContent>
        </Card>
      )}

      <Modal
        open={showBorrar}
        onClose={() => { if (!borrando) setShowBorrar(false); }}
        title="Borrar todos los datos"
        description="Se eliminarán todos los pedidos, productos, facturas y tickets de la base de datos. No se puede deshacer. Escribe tu contraseña de administrador para confirmar."
        footer={
          <>
            <Button variant="outline" onClick={() => setShowBorrar(false)} disabled={borrando} className="flex-1 md:flex-none">Cancelar</Button>
            <Button
              className="flex-1 md:flex-none bg-red-600 hover:bg-red-700 text-white"
              disabled={borrando || !passBorrar}
              onClick={handleBorrarTodo}
            >
              {borrando ? "Borrando..." : "Sí, borrar todo"}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <Label>Contraseña de administrador *</Label>
          <PasswordInput
            value={passBorrar}
            onChange={(e) => { setPassBorrar(e.target.value); setErrorBorrar(""); }}
            placeholder="Tu contraseña actual"
            required
            autoComplete="current-password"
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter" && passBorrar && !borrando) { e.preventDefault(); void handleBorrarTodo(); } }}
          />
          {errorBorrar && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg">{errorBorrar}</p>}
          <p className="text-xs text-zinc-400">Solo se muestra al administrador. Si cambiaste tu contraseña en Mi cuenta, usa la nueva.</p>
        </div>
      </Modal>

      <AlertModal open={!!msg} onClose={() => setMsg(null)} title={msg?.title ?? ""} description={msg?.desc ?? ""} />
    </div>
  );
}
