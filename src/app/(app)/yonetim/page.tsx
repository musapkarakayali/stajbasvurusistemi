import { Database, Mail, ScanText, Bot, HardDrive, Users, ListTodo, ShieldCheck } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailMode } from "@/lib/email";
import { llmStatus } from "@/lib/llm";
import { storageRoot } from "@/lib/storage";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { Alert, Badge, Card, KV, PageHeader, StatCard } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Sistem durumu" };

export default async function AdminHome() {
  await requirePageUser(["ADMIN"]);
  const [byRole, jobs, failedDeliveries, failedEmails, lastAudit, apps, docs] = await Promise.all([
    db.user.groupBy({ by: ["role"], _count: true }),
    db.job.groupBy({ by: ["status"], _count: true }),
    db.notificationDelivery.count({ where: { status: "FAILED" } }),
    db.emailLog.count({ where: { status: "FAILED" } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { actor: true } }),
    db.internshipApplication.count(),
    db.documentVersion.count(),
  ]);
  const llm = llmStatus();
  const mail = emailMode();
  const job = (s: string) => jobs.find((j) => j.status === s)?._count ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Sistem durumu" description="Altyapı bileşenleri, entegrasyon modları ve son işlemler." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Kullanıcı" value={byRole.reduce((a, b) => a + b._count, 0)} icon={<Users className="h-4 w-4" />} hint={byRole.map((r) => `${ROLE_LABELS[r.role as Role]}: ${r._count}`).join(" · ")} href="/yonetim/kullanicilar" />
        <StatCard label="Başvuru / belge sürümü" value={`${apps} / ${docs}`} icon={<Database className="h-4 w-4" />} />
        <StatCard label="İş kuyruğu" value={job("QUEUED") + job("RUNNING")} hint={`${job("DONE")} tamamlandı · ${job("FAILED")} başarısız`} tone={job("FAILED") ? "red" : "gray"} icon={<ListTodo className="h-4 w-4" />} href="/yonetim/kayitlar?sekme=is" />
        <StatCard label="Başarısız gönderim" value={failedDeliveries + failedEmails} tone={failedDeliveries + failedEmails ? "red" : "green"} icon={<Mail className="h-4 w-4" />} href="/yonetim/kayitlar?sekme=bildirim" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Bileşenler ve entegrasyonlar">
          <ul className="space-y-3 text-sm">
            <li className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex-1">
                E-posta {mail === "smtp" ? <Badge tone="green">SMTP</Badge> : <Badge tone="amber">Simülasyon (.eml kaydı)</Badge>}
                <div className="text-xs text-slate-500">SMTP_HOST tanımlanınca gerçek gönderim yapılır.</div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <Bot className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex-1">
                Dil modeli {llm.enabled ? <Badge tone="green">{llm.provider} · {llm.model}</Badge> : <Badge>Kapalı</Badge>}
                <div className="text-xs text-slate-500">{llm.reason ?? (llm.local ? "Kurum ağı içinde" : "Harici uç nokta (izinli)")}</div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <HardDrive className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex-1">
                Dosya depolama <Badge tone="blue">Yerel disk (özel dizin)</Badge>
                <div className="font-mono text-xs break-all text-slate-500">{storageRoot}</div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 text-slate-400" />
              <div className="flex-1">
                Telegram {process.env.TELEGRAM_BOT_TOKEN ? <Badge tone="green">Bağlı</Badge> : <Badge tone="amber">Simülasyon</Badge>} · WhatsApp {process.env.WHATSAPP_CLOUD_TOKEN ? <Badge tone="green">Bağlı</Badge> : <Badge tone="amber">Simülasyon</Badge>}
              </div>
            </li>
          </ul>
        </Card>
        <Card title="Son işlemler" bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {lastAudit.map((a) => (
              <li key={a.id} className="px-5 py-2 text-xs">
                <span className="font-mono text-slate-700">{a.action}</span> <span className="text-slate-500">{a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : "sistem"}</span>
                <span className="float-right text-slate-400">{fmtDateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Ortam">
        <KV
          cols={3}
          items={[
            ["Veritabanı", process.env.DATABASE_URL?.startsWith("file:") ? "SQLite (geliştirme)" : "PostgreSQL"],
            ["Arka plan işleyici", process.env.INLINE_WORKER === "false" ? "Ayrı süreç (npm run worker)" : "Uygulama içi"],
            ["Uygulama adresi", process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://localhost:3000")],
          ]}
        />
      </Card>
      <Alert tone="amber" title="Prototip">
        Bu kurulum yalnızca sentetik verilerle kullanılmalıdır. Canlıya geçiş öncesi KVKK onayı, HTTPS, PostgreSQL, yedekleme ve kurum içi OCR/LLM sunucusu gereklidir (bkz. docs/MIMARI.md).
      </Alert>
    </div>
  );
}
