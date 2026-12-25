import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <div className="text-5xl font-semibold text-slate-300">404</div>
        <h1 className="mt-3 text-lg font-semibold text-slate-800">Sayfa bulunamadı</h1>
        <p className="mt-1 text-sm text-slate-500">Aradığınız kayıt mevcut değil veya görüntüleme yetkiniz yok.</p>
        <Link href="/" className="mt-5 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Ana sayfaya dön
        </Link>
      </div>
    </div>
  );
}
