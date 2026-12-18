import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, isAdminConfigured } from "@/lib/supabase-admin";
import { mapCategoria, toCategoriaRow } from "@/lib/supabase";

const CategoriaSchema = z.object({
  id: z.string().min(1).max(40).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id inválido"),
  nombre: z.string().min(1).max(60),
  orden: z.number().int().nonnegative().max(999).default(0),
});

function noConfig() {
  return NextResponse.json({ ok: false, error: "no_configurado" }, { status: 503 });
}

export async function POST(req: Request) {
  if (!isAdminConfigured) return noConfig();
  try {
    const parsed = CategoriaSchema.parse(await req.json());
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from("categorias").insert(toCategoriaRow(parsed)).select("*").maybeSingle();
    if (error || !data) return NextResponse.json({ ok: false, error: "No se pudo crear la categoría" }, { status: 500 });
    return NextResponse.json({ ok: true, data: mapCategoria(data as Parameters<typeof mapCategoria>[0]) }, { status: 201 });
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return NextResponse.json({ ok: false, error: "Datos inválidos" }, { status: 400 });
    return NextResponse.json({ ok: false, error: "Error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!isAdminConfigured) return noConfig();
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!id) return NextResponse.json({ ok: false, error: "Falta id" }, { status: 400 });
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("categorias").delete().eq("id", id);
  if (error) return NextResponse.json({ ok: false, error: "No se pudo eliminar" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
