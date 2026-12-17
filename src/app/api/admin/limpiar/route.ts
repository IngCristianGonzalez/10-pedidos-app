import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, isAdminConfigured } from "@/lib/supabase-admin";

const BodySchema = z.object({
  password: z.string().min(1),
  confirmacion: z.string().min(1),
});

/**
 * Borrado total de datos del negocio (solo lo expone Mi cuenta para admin,
 * tras pedir la contraseña del admin en el cliente).
 *
 * Orden por FK: facturas (sin cascade) -> tickets (cascade) -> pedidos -> productos.
 * Las mesas no se borran: quedan disponibles y sin pedidos activos.
 *
 * Seguridad: la sesión de la app es local (mock), así que el servidor no puede
 * verificar la contraseña del navegador. Si en Render defines ADMIN_PASSWORD,
 * aquí se exige esa contraseña exacta (recomendado). Sin esa variable se exige
 * la frase de confirmación "BORRAR TODO" que solo envía el modal tras verificar
 * la contraseña del admin en el cliente.
 */
export async function POST(req: Request) {
  if (!isAdminConfigured) return NextResponse.json({ ok: false, error: "no_configurado" }, { status: 503 });
  try {
    const parsed = BodySchema.parse(await req.json());
    const adminEnv = process.env.ADMIN_PASSWORD;
    if (adminEnv) {
      if (parsed.password !== adminEnv) {
        return NextResponse.json({ ok: false, error: "Contraseña de administrador incorrecta" }, { status: 401 });
      }
    } else if (parsed.confirmacion !== "BORRAR TODO") {
      return NextResponse.json({ ok: false, error: "Falta la confirmación de borrado" }, { status: 422 });
    }

    const sb = getSupabaseAdmin();
    const counts: Record<string, number> = {};
    // id centinela: borra todas las filas reales (ids de texto)
    for (const tabla of ["facturas", "tickets_cocina", "pedidos", "productos"] as const) {
      const { data, error } = await sb.from(tabla).delete().neq("id", "__ninguno__").select("id");
      if (error) {
        console.error(`[admin/limpiar] delete ${tabla}:`, error.code, error.message);
        return NextResponse.json({ ok: false, error: `No se pudo borrar ${tabla}: ${error.message}` }, { status: 500 });
      }
      counts[tabla] = data?.length ?? 0;
    }
    const { error: mesaErr } = await sb
      .from("mesas")
      .update({ estado: "disponible", pedido_activo_ids: [], updated_at: new Date().toISOString() })
      .neq("id", "__ninguno__");
    if (mesaErr) console.error("[admin/limpiar] reset mesas:", mesaErr.message);

    return NextResponse.json({ ok: true, data: counts });
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return NextResponse.json({ ok: false, error: "Datos inválidos" }, { status: 400 });
    return NextResponse.json({ ok: false, error: "Error borrando los datos" }, { status: 500 });
  }
}
