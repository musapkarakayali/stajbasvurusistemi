"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { btnClass } from "./ui";

/** Tarayıcı (PWA) bildirim izni. İzin verilirse yeni uygulama içi bildirimler tarayıcı bildirimi olarak da gösterilir. */
export function PushPermission() {
  const [state, setState] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => {
    setState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  if (state === "unsupported") return <p className="text-xs text-slate-500">Bu tarayıcı bildirimleri desteklemiyor.</p>;
  if (state === "granted") return <p className="text-xs text-emerald-700">Tarayıcı bildirimleri açık. Sistem açıkken yeni bildirimler masaüstü bildirimi olarak da görünür.</p>;
  if (state === "denied") return <p className="text-xs text-amber-700">Tarayıcı bildirimleri engellendi. Tarayıcı ayarlarından izin verebilirsiniz.</p>;
  return (
    <button type="button" className={btnClass("secondary", "sm")} onClick={async () => setState(await Notification.requestPermission())}>
      <BellRing className="h-3.5 w-3.5" /> Tarayıcı bildirimlerine izin ver
    </button>
  );
}
