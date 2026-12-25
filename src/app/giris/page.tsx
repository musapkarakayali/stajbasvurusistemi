import { redirect } from "next/navigation";
import { GraduationCap, ShieldCheck, FileCheck2, Bot } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/rbac";
import { ActionForm, SubmitButton } from "@/components/forms";
import { DemoAccounts } from "./demo-accounts";
import { loginAction } from "./actions";

export const metadata = { title: "Giriş" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));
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
          <h2 className="text-2xl font-semibold text-slate-900">Giriş yapın</h2>
          <p className="mt-1 text-sm text-slate-500">Kurumsal e-posta adresiniz ve parolanızla devam edin.</p>
          <ActionForm action={loginAction} className="mt-6 space-y-4">
            <label className="block">
              <span className="label">E-posta</span>
              <input name="email" type="email" required autoComplete="username" className="input" placeholder="ad.soyad@ogr.demo.edu.tr" id="login-email" />
            </label>
            <label className="block">
              <span className="label">Parola</span>
              <input name="password" type="password" required autoComplete="current-password" className="input" id="login-password" />
            </label>
            <SubmitButton className="w-full">Giriş yap</SubmitButton>
          </ActionForm>
          <DemoAccounts />
        </div>
      </div>
    </div>
  );
}
