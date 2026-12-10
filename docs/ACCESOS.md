# Accesos internos — Gigi Papas

> Documento interno del negocio. Ya **no** se muestran en la pantalla de inicio de sesión.
>
> Ojo: la autenticación actual es local (mock en `src/lib/auth.tsx`, contraseña
> por defecto `123456`, cambiable en Mi cuenta). Estos correos/contraseña siguen
> existiendo en el código de la app; ocultarlos del login es solo presentación.
> Para seguridad real hay que migrar a Supabase Auth y cambiar estas claves.

| Rol     | Correo                   | Contraseña inicial |
|---------|--------------------------|--------------------|
| Admin   | admin@gigipapas.com      | `123456`           |
| Mesero  | mesero@gigipapas.com     | `123456`           |
| Cocina  | cocina@gigipapas.com     | `123456`           |
| Caja    | caja@gigipapas.com       | `123456`           |

Cambios de contraseña: Mi cuenta → Cambiar contraseña (se guardan por navegador en `localStorage`, clave `gigi_passwords`).
