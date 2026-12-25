"use client";

/** Aynı formdaki belirtilen isimli tüm onay kutularını seçer / kaldırır. */
export function CheckAll({ name, label = "Tümünü seç" }: { name: string; label?: string }) {
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
      <input
        type="checkbox"
        onChange={(e) => {
          const form = e.currentTarget.closest("form");
          form?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]`).forEach((c) => (c.checked = e.currentTarget.checked));
        }}
      />
      {label}
    </label>
  );
}
