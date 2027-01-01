import { demoRoles, publicDemo } from "@/lib/demo-roles";
import { enterDemo } from "./actions";
import { ArrowRight, Users, Settings } from "lucide-react";
import { redirect } from "next/navigation";
import { GraduationCap, ShieldCheck, FileCheck2, Bot } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/rbac";
import { db } from "@/lib/db";
import { firstStudents } from "@/lib/fixtures/first-students";
import { LoginForm } from "./login-form";

export const metadata = { title: "Giriş" };

export default async function LoginPage({searchParams}:{searchParams:Promise<{rol?:string}>}) {
  const {rol} = await searchParams;
  const user = await getCurrentUser();
  if (user && !(publicDemo && rol)) redirect(homePathFor(user.role));
  const profiles = publicDemo ? [] : await db.studentProfile.findMany({
    where: { user: { isActive: true, role: "STUDENT", email: { in: firstStudents.map(s => s.email) } } },
    select: { user: { select: { email:true } }, _count: { select: { applications:true } } }
  });
  const starters = firstStudents.flatMap(s => {
    const p = profiles.find(p => p.user.email === s.email);
    return p ? [{ email:s.email, count:p._count.applications }] : [];
  }).sort((a,b) => a.count-b.count);
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-indigo-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <div className="text-sm font-semibold">Su Ürünleri Fakültesi</div>
            <div className="text-xs text-white/70">Staj Komisyonu</div>
          </div>
        </div>
        <div>
          <h1 className="max-w-md text-3xl font-semibold leading-tight">Staj sürecinin tamamı, tek merkezî platformda.</h1>
          <p className="mt-3 max-w-md text-sm text-white/75">Başvurudan danışman not girişine kadar evrak, defter, sicil fişi ve bilgilendirme süreçleri dijital ve izlenebilir.</p>
          <ul className="mt-8 space-y-3 text-sm text-white/85">
            <li className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4" /> Komisyon incelemesi ve belge bazında düzeltme
            </li>
            <li className="flex items-center gap-2">
              <Bot className="h-4 w-4" /> Yalnızca onaylı kaynaklara dayanan staj asistanı
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" /> Belgeleri yalnızca yetkili kullanıcılar görüntüleyebilir
            </li>
          </ul>
        </div>
        <div className="text-xs text-white/50">Prototip · yalnızca sentetik verilerle çalışır</div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -top-24 right-20 h-64 w-64 rounded-full bg-white/5" />
      </div>
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2 text-brand-700">
              <GraduationCap className="h-6 w-6" />
              <span className="font-semibold">Akıllı Staj Yönetim Sistemi</span>
            </div>
          </div>
          {publicDemo ? <form action={enterDemo}>
            <h2 className="text-2xl font-semibold text-slate-900">Bir rol seçin</h2>
            <p className="mt-2 mb-5 text-sm text-slate-600">Paneli açmak için bir role tıklayın. Üst menüden istediğiniz zaman rol değiştirebilirsiniz.</p>
            {rol==="bekle" && <p role="alert">Lütfen bir dakika sonra tekrar deneyin.</p>}
            {rol==="kapali" && <p role="alert">Bu demo hesabı şu anda kullanılamıyor.</p>}
            {demoRoles.slice(0,4).map(([,label,email,info],i)=>{
              const Icon=[GraduationCap,FileCheck2,Users,Settings][i];
              return <button key={email} name="account" value={email} aria-label={label}
                className="group mb-3 flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-brand-500 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-600">
                <span className="rounded-lg bg-brand-50 p-2 text-brand-700"><Icon size={22}/></span>
                <span className="flex-1"><strong className="block text-sm text-slate-900">{label}</strong><span className="block text-xs text-slate-500 mt-1">{info}</span></span>
                <ArrowRight className="text-slate-400 group-hover:text-brand-700" size={18}/>
              </button>
            })}
            <details className="py-2 text-sm"><summary className="cursor-pointer font-medium text-brand-700">Diğer öğrenci senaryoları</summary>
              {demoRoles.slice(4).map(([,label,email,info])=><button key={email} name="account" value={email} className="block w-full border-b border-slate-100 py-2 text-left hover:text-brand-700">{label} · {info}</button>)}
            </details>
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Ortak demo ortamı. Değişiklikler diğer ziyaretçilere görünür. Gerçek bilgi veya belge yüklemeyin.</p>
          </form> : <><h2 className="text-2xl font-semibold text-slate-900">Giriş yapın</h2>
          <p className="mt-1 text-sm text-slate-500">Kurumsal e-posta adresiniz ve parolanızla devam edin.</p>
          <LoginForm starters={starters} /></>}
        </div>
      </div>
    </div>
  );
}
