import { NextResponse } from "next/server";
import { getSupabaseAdmin, isAdminConfigured } from "@/lib/supabase-admin";

// Sube la foto de un producto a Supabase Storage (bucket público "productos")
// y devuelve su URL pública lista para guardar en el campo imagen del producto.
const MAX_BYTES = 25 * 1024 * 1024; // 25MB por foto

export async function POST(req: Request) {
  if (!isAdminConfigured) return NextResponse.json({ ok: false, error: "no_configurado" }, { status: 503 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "Falta el archivo" }, { status: 400 });
    if (!file.type.startsWith("image/")) return NextResponse.json({ ok: false, error: "El archivo debe ser una imagen" }, { status: 400 });
    if (file.size === 0 || file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: "La imagen supera los 25MB" }, { status: 400 });

    const sb = getSupabaseAdmin();
    // Bucket público de productos: se crea si no existe (service_role tiene permiso).
    let bucket = "productos";
    const { data: existe } = await sb.storage.getBucket(bucket);
    if (!existe) {
      const { error: crearErr } = await sb.storage.createBucket(bucket, { public: true });
      if (crearErr) {
        console.error("[productos/imagen] crear bucket:", crearErr.message);
        bucket = "negocio"; // bucket que ya crea supabase.sql para el QR
      }
    }

    const nombreLimpio = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "") || "foto.jpg";
    const path = `${Date.now()}-${nombreLimpio}`;
    const buf = Buffer.from(await file.arrayBuffer());
    const { error } = await sb.storage.from(bucket).upload(path, buf, { contentType: file.type, upsert: false });
    if (error) {
      console.error("[productos/imagen] upload:", error.message);
      return NextResponse.json({ ok: false, error: `No se pudo subir: ${error.message}` }, { status: 500 });
    }
    const { data } = sb.storage.from(bucket).getPublicUrl(path);
    return NextResponse.json({ ok: true, data: { url: data.publicUrl, path } }, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ ok: false, error: (e as Error).message || "Error subiendo la imagen" }, { status: 500 });
  }
}
