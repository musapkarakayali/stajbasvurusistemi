"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard, FileText, BookOpen, CalendarDays, HelpCircle, ListChecks, FolderOpen, Send, Notebook, Archive, ArrowRightLeft, MessagesSquare,
  BarChart3, Newspaper, ShieldCheck, Users, Settings, ScrollText, Building2, UserCircle2, Bell, GraduationCap, Menu, X, Inbox,
} from "lucide-react";
import { cx } from "../ui";
import type { Role } from "@/lib/constants";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number; exact?: boolean };
type Section = { title?: string; items: Item[] };

function nav(role: Role, counts: Record<string, number>): Section[] {
  const portal: Section = {
    title: "Bilgi Portalı",
    items: [
      { href: "/portal", label: "Duyurular ve süreç", icon: Newspaper, exact: true },
      { href: "/portal/evraklar", label: "Evrak merkezi", icon: FolderOpen },
      { href: "/portal/rehber", label: "17 adımlı rehber", icon: ListChecks },
      { href: "/portal/takvim", label: "Akademik takvim", icon: CalendarDays },
      { href: "/portal/sss", label: "Sık sorulan sorular", icon: HelpCircle },
    ],
  };
  if (role === "STUDENT")
    return [
      { items: [
        { href: "/ogrenci", label: "Panelim", icon: LayoutDashboard, exact: true },
        { href: "/ogrenci/basvurular", label: "Başvurularım", icon: FileText },
        { href: "/ogrenci/belgelerim", label: "Belgelerim", icon: Archive },
        { href: "/ogrenci/profil", label: "Profilim", icon: UserCircle2 },
      ] },
      portal,
    ];
  if (role === "COMMISSION")
    return [
      { items: [
        { href: "/komisyon", label: "Genel bakış", icon: LayoutDashboard, exact: true },
        { href: "/komisyon/is-kuyrugu", label: "İş kuyruğum", icon: Inbox, badge: counts.queue },
      ] },
      { title: "Başvuru süreci", items: [
        { href: "/komisyon/basvurular", label: "Başvurular", icon: FileText, badge: counts.review },
        { href: "/komisyon/sigorta", label: "Staj bürosu aktarımı", icon: Send, badge: counts.bureau },
      ] },
      { title: "Staj sonu", items: [
        { href: "/komisyon/defterler", label: "Staj defterleri", icon: Notebook, badge: counts.diary },
        { href: "/komisyon/sicil", label: "Sicil fişi arşivi", icon: Archive },
        { href: "/komisyon/danisman-aktarim", label: "Onay ve danışman aktarımı", icon: ArrowRightLeft, badge: counts.transfer },
      ] },
      { title: "Bilgi ve iletişim", items: [
        { href: "/komisyon/chatbot", label: "Chatbot soruları", icon: MessagesSquare, badge: counts.chat },
        { href: "/icerik", label: "İçerik yönetimi", icon: BookOpen },
        { href: "/kurallar", label: "Defter kriterleri", icon: ShieldCheck },
        { href: "/takvim-yonetimi", label: "Takvim yönetimi", icon: CalendarDays },
        { href: "/komisyon/raporlar", label: "Raporlar", icon: BarChart3 },
      ] },
      portal,
    ];
  if (role === "ADVISOR")
    return [{ items: [{ href: "/danisman", label: "Öğrencilerim", icon: GraduationCap, exact: true }] }, portal];
  return [
    { items: [{ href: "/yonetim", label: "Sistem durumu", icon: LayoutDashboard, exact: true }] },
    { title: "Yönetim", items: [
      { href: "/yonetim/kullanicilar", label: "Kullanıcılar ve roller", icon: Users },
      { href: "/yonetim/birimler", label: "Birimler, dönemler, türler", icon: Building2 },
      { href: "/yonetim/ayarlar", label: "Ayarlar ve entegrasyonlar", icon: Settings },
      { href: "/yonetim/kayitlar", label: "Kayıtlar ve işlem geçmişi", icon: ScrollText },
    ] },
    { title: "İçerik", items: [
      { href: "/icerik", label: "İçerik yönetimi", icon: BookOpen },
      { href: "/kurallar", label: "Defter kriterleri", icon: ShieldCheck },
      { href: "/takvim-yonetimi", label: "Takvim ve tatiller", icon: CalendarDays },
      { href: "/komisyon/raporlar", label: "Raporlar", icon: BarChart3 },
    ] },
    portal,
  ];
}

export function Sidebar({ role, counts, name, roleLabel }: { role: Role; counts: Record<string, number>; name: string; roleLabel: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const sections = nav(role, counts);
  const active = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  const body = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-slate-900">Akıllı Staj</div>
          <div className="text-[11px] text-slate-500">Su Ürünleri Fakültesi</div>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {sections.map((s, si) => (
          <div key={si}>
            {s.title && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.title}</div>}
            <ul className="space-y-0.5">
              {s.items.map((i) => (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setOpen(false)}
                    className={cx(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition",
                      active(i) ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    <i.icon className={cx("h-4 w-4 shrink-0", active(i) ? "text-brand-600" : "text-slate-400")} />
                    <span className="flex-1 truncate">{i.label}</span>
                    {!!i.badge && <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{i.badge}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <ul className="space-y-0.5 border-t border-slate-100 pt-4">
            <li>
              <Link href="/bildirimler" onClick={() => setOpen(false)} className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm", path === "/bildirimler" ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100")}>
                <Bell className="h-4 w-4 text-slate-400" /> Bildirimler
              </Link>
            </li>
            <li>
              <Link href="/ayarlar" onClick={() => setOpen(false)} className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm", path === "/ayarlar" ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100")}>
                <Settings className="h-4 w-4 text-slate-400" /> Hesap ve bildirim tercihleri
              </Link>
            </li>
          </ul>
        </div>
      </nav>
      <div className="border-t border-slate-200 px-5 py-3 text-xs">
        <div className="truncate font-medium text-slate-700">{name}</div>
        <div className="text-slate-400">{roleLabel}</div>
      </div>
    </div>
  );
  return (
    <>
      <button className="fixed top-3.5 left-3 z-40 rounded-lg bg-white p-2 shadow ring-1 ring-slate-200 lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç">
        <Menu className="h-5 w-5" />
      </button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">{body}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button className="absolute top-4 right-3 rounded p-1 text-slate-400" onClick={() => setOpen(false)} aria-label="Kapat">
              <X className="h-5 w-5" />
            </button>
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
