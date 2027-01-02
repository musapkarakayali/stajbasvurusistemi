import Link from "next/link";
import { publicDemo } from "@/lib/demo-roles";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/constants";
import { Sidebar } from "@/components/shell/sidebar";
import { NotificationBell } from "@/components/shell/notification-bell";
import { ChatWidget } from "@/components/chat-widget";
import { logoutAction } from "../giris/actions";

export const dynamic = "force-dynamic";

async function sidebarCounts(role: string): Promise<Record<string, number>> {
  if (role !== "COMMISSION") return {};
  const [review, bureau, diary, transfer, chat] = await Promise.all([
    db.internshipApplication.count({ where: { status: "UNDER_REVIEW" } }),
    db.internshipApplication.count({ where: { status: "APPROVED", insuranceItem: null } }),
    db.internshipDiary.count({ where: { status: "IN_REVIEW" } }),
    db.internshipApplication.count({ where: { status: "INTERNSHIP_APPROVED" } }),
    db.chatMessage.count({ where: { reviewStatus: "PENDING" } }),
  ]);
  return { review, bureau, diary, transfer, chat, queue: review + diary + chat };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const [unread, counts] = await Promise.all([db.notification.count({ where: { userId: user.id, readAt: null } }), sidebarCounts(user.role)]);
  const name = `${user.firstName} ${user.lastName}`;
  return (
    <div className="min-h-screen">
      <Sidebar role={user.role} counts={counts} name={name} roleLabel={ROLE_LABELS[user.role] + (user.isCommissionChair ? " · Başkan" : "")} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-end gap-2 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6">
          <div className="mr-auto hidden items-center gap-2 pl-12 text-xs text-amber-700 sm:flex lg:pl-0">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium">Prototip</span>
            <span className="text-slate-500">Yalnızca sentetik veri kullanınız.</span>
          </div>
          {publicDemo && <Link prefetch={false} href="/giris?rol=sec" className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100">Rol değiştir</Link>}
          <NotificationBell initialUnread={unread} />
          <div className="mx-1 h-6 w-px bg-slate-200" />
          <div className="hidden text-right leading-tight sm:block">
            <div className="text-sm font-medium text-slate-800">{name}</div>
            <div className="text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
            {user.firstName[0]}
            {user.lastName[0]}
          </div>
          <form action={logoutAction}>
            <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Çıkış yap" aria-label="Çıkış yap">
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <Suspense>
        <ChatWidget key={user.id} />
      </Suspense>
    </div>
  );
}
