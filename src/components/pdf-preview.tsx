"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";

export function PdfPreview({ url, page = 1, height }: { url: string; page?: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [zoom, setZoom] = useState(100);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let task: PDFDocumentLoadingTask | undefined;
    let render: RenderTask | undefined;
    async function draw() {
      const pdfjs = await import("pdfjs-dist");
      if (disposed) return;
      pdfjs.GlobalWorkerOptions.workerSrc = "/api/pdf-worker";
      task = pdfjs.getDocument({ url, enableXfa: false });
      const pdf = await task.promise;
      const sheet = await pdf.getPage(Math.min(pdf.numPages, Math.max(1, page)));
      const target = canvas.current;
      if (disposed || !target) return;
      const size = sheet.getViewport({scale:1});
      const viewport = sheet.getViewport({scale:Math.min(1800/size.width, 3200/size.height)});
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      render = sheet.render({canvas:target,viewport});
      await render.promise;
      if (!disposed) setState("ready");
    }
    draw().catch(() => { if (!disposed) setState("error"); });
    return () => {
      disposed = true;
      render?.cancel();
      void task?.destroy();
    };
  }, [url, page, attempt]);

  return <section aria-label="PDF önizleme" className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
    <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-1 text-xs">
      <button type="button" aria-label="Küçült" disabled={zoom<=100} onClick={()=>setZoom(zoom-25)} className="p-2 text-base disabled:opacity-40">−</button>
      <button type="button" title="Genişliğe sığdır" onClick={()=>setZoom(100)}>%{zoom}</button>
      <button type="button" aria-label="Büyüt" disabled={zoom>=250} onClick={()=>setZoom(zoom+25)} className="p-2 text-base disabled:opacity-40">+</button>
      <a className="ml-auto text-brand-700 underline" target="_blank" rel="noreferrer" href={url+"#page="+page}>Yeni sekmede aç</a>
    </div>
    {state==="loading" && <p role="status" className="p-6 text-sm">PDF açılıyor…</p>}
    {state==="error" && <div role="alert" className="p-4 text-sm">PDF görüntülenemedi. <button type="button" className="underline" onClick={()=>{setState("loading");setAttempt(n=>n+1)}}>Tekrar dene</button> · <a className="underline" href={url+"?download=1"}>İndir</a></div>}
    <div hidden={state!=="ready"} className="overflow-auto" style={{maxHeight:height}}>
      <canvas ref={canvas} role="img" aria-label={`PDF sayfa ${page}`} className="block h-auto max-w-none" style={{width:zoom+"%"}}/>
    </div>
  </section>;
}
