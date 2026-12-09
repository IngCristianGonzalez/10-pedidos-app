"use client";
import type { PaperSize } from "@/lib/print";

export function PaperSizeSelector({
  value,
  onChange,
  className = "",
}: {
  value: PaperSize;
  onChange: (p: PaperSize) => void;
  className?: string;
}) {
  return (
    <div className={`no-print inline-flex items-center gap-2 ${className}`}>
      <span className="text-xs text-zinc-500">Impresora térmica:</span>
      {(["58mm", "80mm"] as PaperSize[]).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
            value === p
              ? "bg-black text-white border-black"
              : "bg-white text-zinc-600 border-zinc-300 hover:border-black"
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
