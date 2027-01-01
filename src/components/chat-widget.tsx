"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bot, Send, X, BookOpenCheck, CalendarDays, ShieldCheck, Loader2, UserCheck, AlertTriangle, Sparkles } from "lucide-react";
import { cx } from "./ui";

type Source = { title: string; ref?: string | null; date?: string | null; url?: string | null; kind: string };
type Msg = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  outcome?: string | null;
  sources?: Source[];
  reviewStatus?: string;
  staffAnswer?: string | null;
  createdAt: string;
};

const SUGGESTIONS = [
  "Ücretsiz stajda hangi evrakları yüklemem gerekiyor?",
  "Staj sicil fişini kendim mi yüklemeliyim?",
  "05.07.2027 tarihinde başlarsam 20 iş günü staj ne zaman biter?",
  "Resmî tatiller neler?",
];

function ReviewBadge({ m }: { m: Msg }) {
  if (m.reviewStatus === "APPROVED")
    return (
      <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <ShieldCheck className="h-3.5 w-3.5" /> Komisyon bu yanıtın doğru olduğunu onayladı
      </div>
    );
  if (m.reviewStatus === "PENDING")
    return (
      <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-amber-700">
        <Loader2 className="h-3 w-3" /> Komisyon yanıtı bekleniyor
      </div>
    );
  if (m.reviewStatus === "REJECTED")
    return (
      <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-red-700">
        <AlertTriangle className="h-3.5 w-3.5" /> Komisyon bu otomatik yanıtı doğrulamadı
      </div>
    );
  return null;
}

export function ChatWidget() {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conv, setConv] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (params.get("chat") === "1") setOpen(true);
  }, [params]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    fetch("/api/chat", { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (controller.signal.aborted) return;
        if (j.error) throw new Error(j.error);
        setMsgs(j.messages ?? []);
        setConv(j.conversationId ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Sohbet geçmişi yüklenemedi.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || loading || busy) return;
    setError(null);
    setBusy(true);
    setText("");
    setMsgs((m) => [...m, { id: "tmp" + Date.now(), role: "USER", content: question, createdAt: new Date().toISOString() }]);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, conversationId: conv }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Yanıt alınamadı");
      setConv(j.conversationId);
      setMsgs((m) => [...m, j.message]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} className="fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-full bg-brand-600 py-3 pr-5 pl-4 text-sm font-medium text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700" aria-label="Staj asistanını aç">
          <Bot className="h-5 w-5" /> Staj Asistanı
        </button>
      )}
      {open && (
        <div className="animate-fade-in fixed inset-x-2 bottom-2 z-50 flex h-[min(640px,calc(100vh-1rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px]">
          <div className="flex items-center gap-3 bg-gradient-to-r from-brand-700 to-indigo-700 px-4 py-3 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
              <Bot className="h-5 w-5" />
            </div>
            <div className="flex-1 leading-tight">
              <div className="text-sm font-semibold">Akıllı Staj Asistanı</div>
              <div className="text-[11px] text-white/75">Yalnızca staj süreçleri · onaylı kaynaklara dayanır</div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-md p-1 text-white/80 hover:bg-white/10" aria-label="Kapat">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3 py-4">
            {msgs.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-xl bg-white p-3 text-sm text-slate-600 shadow-sm ring-1 ring-slate-100">
                  Merhaba! Staj başvurusu, evraklar, defter, sicil fişi ve staj tarihleri hakkında sorularınızı yanıtlayabilirim. Kaynaklarda doğrulanmış bir cevap bulamazsam sorunuzu staj komisyonuna iletirim.
                </div>
                <div className="text-[11px] font-medium text-slate-400">Örnek sorular</div>
                <div className="flex flex-col gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => ask(s)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 hover:border-brand-300 hover:bg-brand-50">
                      <Sparkles className="mr-1 inline h-3 w-3 text-brand-500" />
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m) =>
              m.role === "USER" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 text-sm whitespace-pre-line text-white">{m.content}</div>
                </div>
              ) : (
                <div key={m.id} className="flex justify-start">
                  <div className={cx("max-w-[90%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm ring-1", m.outcome === "NO_ANSWER" ? "ring-amber-200" : m.outcome === "OUT_OF_SCOPE" ? "ring-slate-200" : "ring-slate-100")}>
                    <div className="whitespace-pre-line">{m.content}</div>
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                        {m.sources.map((s, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-[11px] text-slate-500">
                            {s.kind === "CALENDAR" ? <CalendarDays className="mt-0.5 h-3 w-3 shrink-0" /> : <BookOpenCheck className="mt-0.5 h-3 w-3 shrink-0" />}
                            <span>
                              <span className="font-medium text-slate-600">Kaynak:</span> {s.title}
                              {s.ref ? ` · ${s.ref}` : ""}
                              {s.date ? ` · ${s.date}` : ""}
                              {s.url && (
                                <a href={s.url} target="_blank" rel="noreferrer" className="ml-1 text-brand-700 underline">
                                  bağlantı
                                </a>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <ReviewBadge m={m} />
                    {m.staffAnswer && (m.reviewStatus === "ANSWERED" || m.reviewStatus === "CORRECTED") && (
                      <div className="mt-2 rounded-lg bg-emerald-50 p-2.5 text-[13px] text-emerald-900 ring-1 ring-emerald-200">
                        <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold">
                          <UserCheck className="h-3.5 w-3.5" /> Staj komisyonunun yanıtı {m.reviewStatus === "CORRECTED" && "(düzeltilmiş)"}
                        </div>
                        <div className="whitespace-pre-line">{m.staffAnswer}</div>
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            {loading && <p className="text-xs text-slate-500">Sohbet yükleniyor…</p>}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Kaynaklar taranıyor…
              </div>
            )}
            {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
            <div ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(text);
                }
              }}
              rows={1}
              maxLength={1000}
              placeholder="Stajla ilgili sorunuzu yazın…"
              className="input max-h-28 min-h-[40px] resize-none"
            />
            <button type="submit" disabled={loading || busy || !text.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40" aria-label="Gönder">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
