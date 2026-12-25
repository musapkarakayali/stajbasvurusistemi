"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

/** Arka plan işi (belge analizi vb.) sürerken sayfayı periyodik olarak tazeler. */
export function AutoRefresh({ active, intervalMs = 2500, label }: { active: boolean; intervalMs?: number; label?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(t);
  }, [active, intervalMs, router]);
  if (!active || !label) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}
