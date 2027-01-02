"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { History, Plus, RefreshCw, ChevronRight, ArrowLeft, Bot, Send, X, BookOpenCheck, CalendarDays, ShieldCheck, Loader2, UserCheck, AlertTriangle, Sparkles } from "lucide-react";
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

const topics = [
  ["Evraklar", "Ücretsiz stajda hangi evrakları yüklemem gerekiyor?", "Staj belgelerini taramak yerine fotoğrafını yükleyebilir miyim?", "Tarama uygulamasının logosu belgede kalabilir mi?"],
  ["Sicil fişi", "Staj sicil fişi zarfını kim mühürler?", "Staj sicil fişini kendim mi yüklemeliyim?"],
  ["Takvim", "Resmî tatiller neler?", "05.07.2027 tarihinde başlarsam 20 iş günü staj ne zaman biter?"],
  ["Erasmus", "Erasmus stajım zorunlu staj yerine geçer mi?"],
];
const questions = topics.flatMap(t => t.slice(1));
type Thread = { id: string; title: string; createdAt: string };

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
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Thread[] | null>(null);
  const [offset, setOffset] = useState(0);
  const request = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const asked = msgs.filter(m => m.role === "USER").map(m => m.content.toLocaleLowerCase("tr-TR").trim());
  const last = asked.at(-1) ?? "";
  const topic = /erasmus/.test(last) ? 3 : /tatil|tarih|gün|takvim/.test(last) ? 2 : /sicil|zarf|mühür/.test(last) ? 1 : 0;
  const remaining = Array.from(new Set([...(msgs.length ? topics[topic].slice(1) : []), ...topics.map(t=>t[1]), ...questions]))
    .filter(q => !asked.includes(q.toLocaleLowerCase("tr-TR")));
  const options = [...remaining.slice(offset), ...remaining.slice(0,offset)].slice(0,msgs.length ? 3 : 4);

  function reset(show = true) {
    request.current++;
    setOpen(show); setMsgs([]); setConv(null); setText(""); setHistory(null);
    setError(null); setLoading(false); setBusy(false); setOffset(0);
  }

  async function load(id?: string) {
    const ticket = ++request.current;
    setError(null); setLoading(true);
    if (!id) setHistory([]);
    try {
      const r = await fetch("/api/chat" + (!id ? "?history=1" : id === "latest" ? "" : "?conversation=" + encodeURIComponent(id)), {cache:"no-store"});
      const data = await r.json();
      if (ticket !== request.current) return;
      if (!r.ok) throw new Error();
      if (!id) setHistory(data.history);
      else {
        setConv(data.conversationId); setMsgs(data.messages); setText(""); setHistory(null); setOffset(0);
      }
    } catch {
      if (ticket === request.current) setError("Sohbet yüklenemedi. Geçmişten tekrar deneyin.");
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (params.get("chat") !== "1") return;
    reset();
    void load(params.get("conversation") || "latest");
    const url = new URL(window.location.href);
    url.searchParams.delete("chat"); url.searchParams.delete("conversation");
    window.history.replaceState(null, "", url);
  }, [params]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") reset(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  useEffect(() => {
    if (msgs.length && !history) end.current?.scrollIntoView({block:"end"});
  }, [msgs, busy, history]);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || loading || busy) return;
    setError(null);
    const ticket = ++request.current;
    setOffset(0); setBusy(true);
    setText("");
    setMsgs((m) => [...m, { id: "tmp" + Date.now(), role: "USER", content: question, createdAt: new Date().toISOString() }]);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, conversationId: conv }) });
      const j = await r.json();
      if (ticket !== request.current) return;
      if (!r.ok) throw new Error(j.error || "Yanıt alınamadı");
      setConv(j.conversationId);
      setMsgs((m) => [...m, j.message]);
    } catch (e) {
      if (ticket !== request.current) return;
      setText(question); setMsgs(m=>m.slice(0,-1));
      setError((e as Error).message);
    } finally {
      if (ticket === request.current) setBusy(false);
    }
  };

  return (
    <>
      {!open && (
        <button onClick={() => reset()} className="fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-full bg-brand-600 py-3 pr-5 pl-4 text-sm font-medium text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700" aria-label="Staj asistanını aç">
          <Bot className="h-5 w-5" /> Staj Asistanı
        </button>
      )}
      {open && (
        <div className="animate-fade-in fixed inset-x-2 bottom-2 z-50 flex h-[min(680px,calc(100dvh-1rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[420px]">
          <div className="flex items-center gap-3 bg-gradient-to-r from-brand-700 to-indigo-700 px-4 py-3 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
              <Bot className="h-5 w-5" />
            </div>
            <div className="flex-1 leading-tight">
              <div className="text-sm font-semibold">Akıllı Staj Asistanı</div>
              <div className="text-[11px] text-white/75">Staj komisyonu · Bilgi ve destek</div>
            </div>
            <button onClick={() => reset(false)} className="rounded-md p-1 text-white/80 hover:bg-white/10" aria-label="Kapat">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex justify-between border-b border-slate-100 px-4 py-2 text-xs font-semibold text-brand-700">
            <button onClick={()=>reset()} className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 hover:bg-brand-100"><Plus size={15}/> Yeni sohbet</button>
            <button disabled={busy || loading} onClick={()=>history ? setHistory(null) : void load()} className="flex items-center gap-1.5 rounded-lg px-2 py-2 hover:bg-slate-100 disabled:opacity-50">
              {history ? <><ArrowLeft size={15}/> Sohbete dön</> : <><History size={15}/> Geçmiş</>}
            </button>
          </div>
          <div key={history ? "archive" : conv || "new"} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-50 px-4 py-4 [overflow-wrap:anywhere]">
            {history ? <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-800">Son sohbetler</h3>
              {!loading && !error && !history.length && <p className="text-sm text-slate-500">Henüz bir sohbet başlatmadınız.</p>}
              {history.map(item=><button key={item.id} disabled={loading} onClick={()=>void load(item.id)} className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-brand-300">
                <span className="flex-1 text-sm text-slate-800">{item.title}<time className="mt-1 block text-xs text-slate-500">{new Date(item.createdAt).toLocaleString("tr-TR",{dateStyle:"medium",timeStyle:"short"})}</time></span><ChevronRight size={16}/>
              </button>)}
            </section> : <>
            {!msgs.length && !loading && <div className="pb-2 pt-1">
              <h3 className="text-lg font-semibold tracking-tight text-slate-900">Stajla ilgili neyi merak ediyorsun?</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">Bir soru seç veya kendi sorunu yaz. Doğrulanmış bir yanıt bulamazsam sorunu komisyona iletirim.</p>
            </div>}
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
            {!loading && !busy && <section className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{msgs.length ? "Bunları da sorabilirsin" : "Sık sorulan sorular"}</span>
                {remaining.length > options.length && <button className="flex items-center gap-1 p-1 text-brand-700" onClick={()=>setOffset((offset+options.length)%remaining.length)}><RefreshCw size={13}/> Başka sorular</button>}
              </div>
              {options.map(q=>
                <button key={q} onClick={()=>ask(q)} className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-[13px] leading-5 text-slate-700 transition hover:border-brand-300 hover:bg-brand-50">
                  <Sparkles className="shrink-0 text-brand-500" size={15}/><span className="flex-1">{q}</span><ChevronRight size={14} className="text-slate-400"/>
                </button>)}
              {!options.length && <button onClick={()=>reset()} className="text-sm text-brand-700">Yeni bir sohbet başlat</button>}
            </section>}
            </>}
            {loading && <p className="text-xs text-slate-500">Sohbet yükleniyor…</p>}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Kaynaklar taranıyor…
              </div>
            )}
            {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
            <div ref={end} />
          </div>
          {!history && <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
          >
            <textarea
              aria-label="Staj sorusu"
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
          </form>}
        </div>
      )}
    </>
  );
}
