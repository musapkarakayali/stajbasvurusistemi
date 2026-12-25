import Link from "next/link";
import { FileText, Notebook, MessagesSquare, Send, ArrowRightLeft, ShieldAlert, ChevronRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtRelative } from "@/lib/format";

export const metadata = { title: "İş kuyruğum" };

type Item = { href: string; title: string; sub: string; at: Date | null; icon: React.ReactNode; tag?: React.ReactNode };

export default async function WorkQueue() {
  await requirePageUser(["COMMISSION"]);
  const [reviews, diaries, chats, bureau, transfer] = await Promise.all([
    db.internshipApplication.findMany({ where: { status: "UNDER_REVIEW" }, include: { student: { include: { user: true } }, company: true }, orderBy: { submittedAt: "asc" } }),
    db.internshipDiary.findMany({ where: { status: "IN_REVIEW" }, include: { application: { include: { student: { include: { user: true } } } } }, orderBy: { submittedAt: "asc" } }),
    db.chatMessage.findMany({ where: { reviewStatus: "PENDING" }, include: { conversation: { include: { user: true } } }, orderBy: { createdAt: "asc" } }),
    db.internshipApplication.count({ where: { status: "APPROVED", insuranceItem: null } }),
    db.internshipApplication.count({ where: { status: "INTERNSHIP_APPROVED", advisorItem: null } }),
  ]);
  const items: Item[] = [
    ...reviews.map((a) => ({
      href: `/komisyon/basvurular/${a.id}`,
      title: `${a.student.user.firstName} ${a.student.user.lastName} – başvuru incelemesi`,
      sub: a.company?.name ?? "",
      at: a.submittedAt,
      icon: <FileText className="h-4 w-4 text-indigo-600" />,
    })),
    ...diaries.map((d) => ({
      href: `/komisyon/defterler/${d.id}`,
      title: `${d.application.student.user.firstName} ${d.application.student.user.lastName} – staj defteri`,
      sub: `${d.pageCount} sayfa`,
      at: d.submittedAt,
      icon: <Notebook className="h-4 w-4 text-violet-600" />,
    })),
    ...chats.map((c) => ({
      href: "/komisyon/chatbot",
      title: `Chatbot sorusu: “${c.question?.slice(0, 80)}”`,
      sub: `${c.conversation.user.firstName} ${c.conversation.user.lastName}`,
      at: c.createdAt,
      icon: <MessagesSquare className="h-4 w-4 text-amber-600" />,
    })),
  ].sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));

  return (
    <div className="space-y-6">
      <PageHeader title="İş kuyruğum" description="Komisyonun bekleyen tüm işleri, en eski talep en üstte." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/komisyon/sigorta" className="card flex items-center gap-3 p-4 hover:border-brand-200">
          <Send className="h-5 w-5 text-teal-600" />
          <div className="flex-1 text-sm">
            <div className="font-medium">{bureau} başvuru staj bürosuna gönderilmeyi bekliyor</div>
            <div className="text-xs text-slate-500">Toplu Excel oluşturup tek e-postada gönderin</div>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </Link>
        <Link href="/komisyon/danisman-aktarim" className="card flex items-center gap-3 p-4 hover:border-brand-200">
          <ArrowRightLeft className="h-5 w-5 text-emerald-600" />
          <div className="flex-1 text-sm">
            <div className="font-medium">{transfer} öğrenci danışman aktarımı bekliyor</div>
            <div className="text-xs text-slate-500">“AKTAR” ile danışman not listesine ekleyin</div>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Bekleyen iş yok" description="Tüm başvurular, defterler ve sorular incelendi." />
      ) : (
        <Card bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {items.map((i, k) => (
              <li key={k}>
                <Link href={i.href} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  {i.icon}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{i.title}</div>
                    <div className="text-xs text-slate-500">{i.sub}</div>
                  </div>
                  {i.tag}
                  <span className="text-xs whitespace-nowrap text-slate-400">{i.at ? fmtRelative(i.at) : ""}</span>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
