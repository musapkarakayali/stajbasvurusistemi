"use client";

import { useState, type ReactNode } from "react";

/** Radyo seçimine göre bir bölümü gösterir/gizler (örn. ücretli staj → banka bilgileri). */
export function PaidSwitch({ defaultPaid, disabled, children }: { defaultPaid: boolean; disabled?: boolean; children: ReactNode }) {
  const [paid, setPaid] = useState(defaultPaid);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { v: false, l: "Ücretsiz staj" },
          { v: true, l: "Ücretli staj" },
        ].map((o) => (
          <label key={String(o.v)} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${paid === o.v ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600"}`}>
            <input type="radio" name="isPaid" value={o.v ? "1" : "0"} checked={paid === o.v} onChange={() => setPaid(o.v)} disabled={disabled} />
            {o.l}
          </label>
        ))}
      </div>
      {paid && <div className="animate-fade-in">{children}</div>}
    </div>
  );
}
