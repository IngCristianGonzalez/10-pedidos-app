import React, { useState } from "react";
export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#FF6B00]/30 focus:border-[#FF6B00] ${props.className || ""}`} />;
}
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={show ? "text" : "password"}
        className={`w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 pr-11 text-sm outline-none focus:ring-2 focus:ring-[#FF6B00]/30 focus:border-[#FF6B00] ${props.className || ""}`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={show}
        title={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
      >
        {show ? (
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
            <line x1="2" y1="2" x2="22" y2="22" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.5-7 11-7 11 7 11 7-3.5 7-11 7-11-7-11-7z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
/**
 * Precio en COP: nace vacío (nada de "0" inicial que hay que borrar),
 * muestra separadores de miles al digitar (15000 -> 15.000) y trae el "$".
 * value 0 = vacío. onChange recibe el número limpio (solo dígitos).
 */
export function PrecioCOPInput({
  value,
  onChange,
  className = "",
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (precio: number) => void;
}) {
  const display = value > 0 ? value.toLocaleString("es-CO") : "";
  return (
    <div className="relative">
      <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-400 pointer-events-none">$</span>
      <input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={display}
        onChange={(e) => {
          const limpio = e.target.value.replace(/\D/g, "").slice(0, 9);
          onChange(limpio === "" ? 0 : Math.min(999999999, Number(limpio)));
        }}
        onFocus={(e) => { e.target.select(); props.onFocus?.(e); }}
        placeholder={props.placeholder ?? "Ej: 15000"}
        className={`w-full rounded-lg border border-zinc-300 bg-white pl-7 pr-3 py-2 text-sm tabular-nums outline-none focus:ring-2 focus:ring-[#FF6B00]/30 focus:border-[#FF6B00] ${className}`}
      />
    </div>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#FF6B00]/30 focus:border-[#FF6B00] ${props.className || ""}`} />;
}
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#FF6B00]/30 focus:border-[#FF6B00] ${props.className || ""}`} />;
}
export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="text-sm font-medium text-zinc-700">{children}</label>;
}
