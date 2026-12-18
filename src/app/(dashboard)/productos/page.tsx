"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { formatCOP } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select, Label, PrecioCOPInput } from "@/components/ui/input";
import { Producto, CategoriaProducto, BEBIDAS_POR_COMBO, requiereBebida } from "@/types";
import { useAuth } from "@/lib/auth";
import { ConfirmModal, AlertModal } from "@/components/ui/modal";


export default function ProductosPage() {
  const { productos, categorias, addCategoria, deleteCategoria, addProducto, updateProducto, deleteProducto, conCarga } = useStore();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string>("todas");
  const [editing, setEditing] = useState<Producto | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [nuevaCat, setNuevaCat] = useState("");
  const [catAntesCombo, setCatAntesCombo] = useState<CategoriaProducto>("otros");
  const [creandoCat, setCreandoCat] = useState(false);
  const [subiendoImg, setSubiendoImg] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [avisoImg, setAvisoImg] = useState<string | null>(null);
  const handleSubirImagen = async (f: File) => {
    setSubiendoImg(true);
    const r = await conCarga("Subiendo imagen a Supabase...", async () => {
      try {
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch("/api/productos/imagen", { method: "POST", body: fd });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) return { ok: false as const, error: json?.error || `Error ${res.status}` };
        return { ok: true as const, url: json.data.url as string };
      } catch (e) {
        return { ok: false as const, error: (e as Error).message || "Error de red" };
      }
    });
    setSubiendoImg(false);
    if (!r.ok) { setAvisoImg(`No se pudo subir la imagen: ${r.error}`); return; }
    setForm((prev) => ({ ...prev, imagen: r.url }));
  };
  const handleCrearCat = async () => {
    if (!nuevaCat.trim() || creandoCat) return;
    setCreandoCat(true);
    const r = await addCategoria(nuevaCat);
    setCreandoCat(false);
    if (r.ok) setNuevaCat("");
  };
  const [form, setForm] = useState<Omit<Producto, "id" | "createdAt">>({
    nombre: "",
    descripcion: "",
    precio: 0,
    categoria: "otros",
    imagen: "",
    disponible: true,
  });

  const esCombo = requiereBebida(form.categoria);
  const toggleCombo = (activo: boolean) => {
    if (activo) {
      if (!requiereBebida(form.categoria)) { setCatAntesCombo(form.categoria); setForm({ ...form, categoria: "combos" }); }
    } else {
      setForm({ ...form, categoria: !requiereBebida(catAntesCombo) ? catAntesCombo : "otros" });
    }
  };

  const filtrados = productos.filter((p) => {
    const matchCat = cat === "todas" || p.categoria === cat;
    const matchQuery = p.nombre.toLowerCase().includes(query.toLowerCase()) || p.descripcion.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQuery;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombre || !form.precio || guardando) return;
    setGuardando(true);
    let r: { ok: boolean };
    if (editing) {
      r = await updateProducto(editing.id, form);
      if (r.ok) setEditing(null);
    } else {
      const nuevo: Producto = {
        id: `p${Date.now()}`,
        createdAt: new Date().toISOString(),
        ...form,
        imagen: form.imagen || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400",
      };
      r = await addProducto(nuevo);
    }
    setGuardando(false);
    if (!r.ok) return; // el store ya revirtió el cambio optimista y mostró el error
    setForm({ nombre: "", descripcion: "", precio: 0, categoria: "otros", imagen: "", disponible: true });
    setShowForm(false);
  };

  const handleEdit = (p: Producto) => {
    setEditing(p);
    setCatAntesCombo(!requiereBebida(p.categoria) ? p.categoria : "otros");
    setForm({ nombre: p.nombre, descripcion: p.descripcion, precio: p.precio, categoria: p.categoria, imagen: p.imagen, disponible: p.disponible });
    setShowForm(true);
  };

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const canEdit = user?.rol === "admin";
  const pendingDelete = confirmId ? productos.find((p) => p.id === confirmId) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h1 className="text-2xl font-black">Productos <span className="text-[#FF6B00]">Menú Gigi</span></h1>
        <div className="flex gap-2">
          <span className="bg-black text-white px-3 py-1.5 rounded-full text-sm self-center">{productos.length} productos</span>
          {canEdit && <Button onClick={() => { setEditing(null); setForm({ nombre: "", descripcion: "", precio: 0, categoria: "otros", imagen: "", disponible: true }); setShowForm(!showForm); }}>{showForm ? "Cerrar" : "+ Nuevo"}</Button>}
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <Input placeholder="Buscar papas, hamburguesa..." value={query} onChange={(e) => setQuery(e.target.value)} className="md:max-w-sm" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="todas">Todas las categorías</option>
          {categorias.map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}
        </Select>
      </div>

      {canEdit && (
        <Card className="border-blue-200/70">
          <CardContent className="pt-4 space-y-3">
            <p className="font-black tracking-tight text-sm">Categorías del menú</p>
            <p className="text-xs text-zinc-500">Crea las tuyas (ej. pizzas, postres, jugos). Las bebidas van aparte: si creas la categoría <b>bebidas</b>, al pedir un combo se escogen de ahí.</p>
            <div className="flex flex-wrap gap-1.5">
              {categorias.map((c) => {
                const n = productos.filter((x) => x.categoria === c).length;
                return (
                  <span key={c} className="inline-flex items-center gap-1.5 bg-zinc-100 border rounded-full pl-3 pr-1.5 py-1 text-xs font-bold capitalize">
                    {c} <span className="text-zinc-400 tabular-nums">({n})</span>
                    {c !== "otros" && (
                      <button type="button" onClick={() => deleteCategoria(c)} aria-label={`Eliminar categoría ${c}`} title={`Eliminar ${c}`} className="h-6 w-6 grid place-items-center rounded-full bg-white border text-red-600 hover:bg-red-50 font-black">×</button>
                    )}
                  </span>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Input value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} placeholder="Nueva categoría, ej: pizzas" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void handleCrearCat(); } }} className="max-w-xs" />
              <Button type="button" variant="secondary" disabled={creandoCat || !nuevaCat.trim()} onClick={handleCrearCat}>{creandoCat ? "Creando..." : "+ Crear categoría"}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {showForm && canEdit && (
        <Card className="border-[#FF6B00]/30">
          <CardContent className="pt-4">
            <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
              <div>
                <Label>Nombre *</Label>
                <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Papas Gigi Especial" required autoFocus />
              </div>
              <div>
                <Label>Precio COP *</Label>
                <PrecioCOPInput value={form.precio} onChange={(precio) => setForm({ ...form, precio })} required aria-label="Precio en pesos COP" />
                <p className="text-xs text-zinc-400 mt-1 tabular-nums">{form.precio > 0 ? `= ${formatCOP(form.precio)} COP` : "Digita el precio, ej: 15000 = $15.000"}</p>
              </div>
              <div>
                <Label>Categoría</Label>
                <Select value={form.categoria} onChange={(e) => { const v = e.target.value as CategoriaProducto; if (!requiereBebida(v)) setCatAntesCombo(v); setForm({ ...form, categoria: v }); }}>
                  {Array.from(new Set([...categorias, form.categoria])).map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}
                </Select>
              </div>
              <div>
                <Label>Disponible</Label>
                <Select value={String(form.disponible)} onChange={(e) => setForm({ ...form, disponible: e.target.value === "true" })}>
                  <option value="true">Sí</option>
                  <option value="false">No (agotado)</option>
                </Select>
              </div>
              <label className={`md:col-span-2 flex items-start gap-3 border rounded-xl p-3 cursor-pointer select-none ${esCombo ? "border-[#FF6B00] bg-orange-50" : "border-zinc-200 bg-white hover:bg-zinc-50"}`}>
                <input type="checkbox" checked={esCombo} onChange={(e) => toggleCombo(e.target.checked)} className="h-5 w-5 mt-0.5 accent-[#FF6B00] cursor-pointer shrink-0" aria-label="Es un combo o cono" />
                <span>
                  <span className="block text-sm font-black tracking-tight">Es un combo o cono</span>
                  <span className="block text-xs text-zinc-500 mt-0.5">Al pedirlo, el cliente escogerá las {BEBIDAS_POR_COMBO} bebidas incluidas (categoría <b>bebidas</b>). Se verá en el carrito, el ticket de cocina y WhatsApp.</span>
                </span>
              </label>
              <div className="md:col-span-2">
                <Label>Descripción</Label>
                <Textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Descripción corta" rows={2} />
              </div>
              <div className="md:col-span-2">
                <Label>Imagen del producto</Label>
                <Input value={form.imagen} onChange={(e) => setForm({ ...form, imagen: e.target.value })} placeholder="https://... o sube el archivo abajo" />
                <p className="text-xs text-zinc-400 mt-1">Vacío = imagen por defecto. Puedes pegar una URL o subir el archivo: queda guardado en Supabase Storage.</p>
                <label
                  htmlFor="producto-imagen-file"
                  onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
                  onDragLeave={() => setArrastrando(false)}
                  onDrop={(e) => { e.preventDefault(); setArrastrando(false); const f = e.dataTransfer.files?.[0]; if (f && !subiendoImg) void handleSubirImagen(f); }}
                  className={`mt-2 flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition cursor-pointer ${arrastrando ? "border-[#FF6B00] bg-orange-50" : "border-zinc-300 bg-zinc-50/60 hover:border-[#FF6B00]/60 hover:bg-orange-50/50"} ${subiendoImg ? "opacity-60 pointer-events-none" : ""}`}
                >
                  <span className={`h-11 w-11 grid place-items-center rounded-full ${arrastrando ? "bg-[#FF6B00] text-white" : "bg-white border border-zinc-200 text-[#FF6B00]"}`} aria-hidden>
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0L8 8m4-4 4 4" /><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
                  </span>
                  <span className="text-sm font-black tracking-tight">{subiendoImg ? "Subiendo imagen..." : arrastrando ? "Suelta la imagen aquí" : "Haz clic o arrastra la imagen aquí"}</span>
                  <span className="text-xs text-zinc-400">Foto de tu teléfono o computador · máx. 25MB · se guarda en Supabase Storage</span>
                </label>
                <input
                  id="producto-imagen-file"
                  type="file"
                  accept="image/*"
                  disabled={subiendoImg}
                  className="sr-only"
                  aria-label="Subir imagen del producto"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleSubirImagen(f); e.target.value = ""; }}
                />
                {form.imagen && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.imagen} alt="Imagen del producto" className="mt-2 h-28 w-auto rounded-xl object-cover border" />
                )}
              </div>
              <div className="md:col-span-2 flex gap-2">
                <Button type="submit" disabled={guardando || !form.nombre.trim() || !form.precio}>{guardando ? "Guardando..." : editing ? "Actualizar" : "Crear producto"}</Button>
                <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditing(null); }}>Cancelar</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {filtrados.map((p) => (
          <Card key={p.id} className="overflow-hidden flex flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.imagen} alt={p.nombre} className="h-40 w-full object-cover" />
            <CardContent className="flex-1 flex flex-col">
              <div className="flex justify-between items-start gap-2">
                <p className="font-bold leading-tight">{p.nombre}</p>
                <Badge className={p.disponible ? "bg-green-100 text-green-800 border-green-200" : "bg-red-100 text-red-800 border-red-200"}>{p.disponible ? "Disponible" : "Agotado"}</Badge>
              </div>
              <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{p.descripcion}</p>
              <p className="font-black text-[#FF6B00] mt-2 text-lg">{formatCOP(p.precio)}</p>
              <p className="text-xs text-zinc-400 capitalize mb-3">{p.categoria}</p>
              {canEdit && (
                <div className="mt-auto flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => handleEdit(p)}>Editar</Button>
                  <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50 flex-1" onClick={() => setConfirmId(p.id)}>Eliminar</Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {filtrados.length === 0 && <p className="text-center text-zinc-500 py-8">Sin resultados para &quot;{query}&quot;</p>}
      {!canEdit && <p className="text-xs text-center text-zinc-400">Solo rol <b>admin</b> puede crear/editar. Entra con un usuario administrador</p>}
      <ConfirmModal
        open={!!confirmId}
        onClose={() => setConfirmId(null)}
        onConfirm={async () => { if (confirmId) { const r = await deleteProducto(confirmId); if (r.ok) setSuccessMsg("Producto eliminado correctamente"); } }}
        title={`Eliminar ${pendingDelete?.nombre ?? "producto"}?`}
        description="Esta acción no se puede deshacer. El producto se eliminará de la carta."
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
      />
      <AlertModal open={!!successMsg} onClose={() => setSuccessMsg(null)} title="Listo" description={successMsg ?? ""} />
      <AlertModal open={!!avisoImg} onClose={() => setAvisoImg(null)} title="No se pudo subir" description={avisoImg ?? ""} />
    </div>
  );
}
