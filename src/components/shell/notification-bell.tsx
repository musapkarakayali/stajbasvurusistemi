"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { cx } from "../ui";

type N = { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string };

export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<N[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    let last = initialUnread;
    const t = setInterval(async () => {
      const r = await fetch("/api/notifications?count=1").catch(() => null);
      if (!r?.ok) return;
      const { unread: n } = await r.json();
      if (n > last && typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("Akıllı Staj", { body: `${n - last} yeni bildiriminiz var.`, icon: "/icon.svg" });
      }
      last = n;
      setUnread(n);
    }, 30_000);
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => {
      clearInterval(t);
      document.removeEventListener("mousedown", close);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    setOpen(!open);
    if (!open) {
      const r = await fetch("/api/notifications");
      if (r.ok) {
        const j = await r.json();
        setItems(j.items);
        setUnread(j.unread);
      }
    }
  };

  const markAll = async () => {
    await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ all: true }) });
    setUnread(0);
    setItems((x) => x?.map((n) => ({ ...n, readAt: new Date().toISOString() })) ?? null);
    router.refresh();
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label="Bildirimler">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="animate-fade-in absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <span className="text-sm font-semibold">Bildirimler</span>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs text-brand-700 hover:underline">
                Tümünü okundu say
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items === null && <li className="px-4 py-6 text-center text-sm text-slate-400">Yükleniyor…</li>}
            {items?.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-400">Bildirim yok</li>}
            {items?.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.link ?? "/bildirimler"}
                  onClick={() => {
                    fetch("/api/notifications", { method: "POST", body: JSON.stringify({ id: n.id }) });
                    setOpen(false);
                  }}
                  className={cx("block border-b border-slate-50 px-4 py-2.5 hover:bg-slate-50", !n.readAt && "bg-brand-50/50")}
                >
                  <div className="flex items-start gap-2">
                    {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-800">{n.title}</div>
                      <div className="line-clamp-2 text-xs whitespace-pre-line text-slate-500">{n.body}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString("tr-TR")}</div>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/bildirimler" onClick={() => setOpen(false)} className="block border-t border-slate-100 py-2 text-center text-xs font-medium text-brand-700 hover:bg-slate-50">
            Tüm bildirimler
          </Link>
        </div>
      )}
    </div>
  );
}
