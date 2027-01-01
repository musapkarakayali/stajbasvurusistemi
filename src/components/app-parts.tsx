import { PdfPreview } from "./pdf-preview";
import { SheetPreview } from "./sheet-preview";
import { CheckCircle2, XCircle, AlertTriangle, EyeOff, HelpCircle, MinusCircle, Circle, FileText, Download, ExternalLink } from "lucide-react";
import { APP_STATUS_META, CHECK_RESULT_META, STUDENT_TIMELINE, type AppStatus, type CheckResult } from "@/lib/constants";
import { Badge, cx } from "./ui";
import { fmtBytes, fmtDateTime } from "@/lib/format";


/** Öğrencinin süreçteki yerini gösteren adım çizelgesi. */
export function Timeline({ status }: { status: AppStatus }) {
  const idx = STUDENT_TIMELINE.findIndex((s) => s.statuses.includes(status));
  const rejected = status === "REJECTED";
  return (
    <ol className="flex flex-col gap-0 sm:flex-row sm:items-start">
      {STUDENT_TIMELINE.map((s, i) => {
        const done = i < idx || (i === idx && (status === "TRANSFERRED_TO_ADVISOR" || status === "INTERNSHIP_APPROVED"));
        const current = i === idx && !done;
        const warn = current && ["NEEDS_STUDENT_ACTION", "REVISION_REQUESTED", "DIARY_REVISION"].includes(status);
        return (
          <li key={s.key} className="relative flex flex-1 items-start gap-3 pb-4 sm:flex-col sm:items-center sm:pb-0 sm:text-center">
            {i < STUDENT_TIMELINE.length - 1 && <span className={cx("absolute top-3 left-3 h-full w-0.5 sm:top-3 sm:left-1/2 sm:h-0.5 sm:w-full", i < idx ? "bg-brand-500" : "bg-slate-200")} />}
            <span
              className={cx(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-4 ring-white",
                done ? "bg-brand-600 text-white" : current ? (rejected ? "bg-red-500 text-white" : warn ? "bg-amber-500 text-white" : "bg-brand-100 text-brand-700 ring-brand-100") : "bg-slate-100 text-slate-400",
              )}
            >
              {done ? "✓" : i + 1}
            </span>
            <span className={cx("text-xs sm:mt-2 sm:px-1", current ? "font-semibold text-slate-900" : done ? "text-slate-600" : "text-slate-400")}>
              {current ? APP_STATUS_META[status].label : s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function fileUrl(kind: string, id: string, opts: { download?: boolean; page?: number } = {}) {
  return `/api/files/${kind}/${id}${opts.download ? "?download=1" : ""}${opts.page ? `#page=${opts.page}` : ""}`;
}

export function FileLine({ kind, id, name, size, date, extra }: { kind: string; id: string; name: string; size?: number; date?: Date; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
      <FileText className="h-5 w-5 shrink-0 text-slate-400" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-slate-800">{name}</div>
        <div className="text-xs text-slate-400">
          {size !== undefined && fmtBytes(size)}
          {date && ` · ${fmtDateTime(date)}`}
        </div>
      </div>
      {extra}
      <a href={fileUrl(kind, id)} target="_blank" rel="noreferrer" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Görüntüle">
        <ExternalLink className="h-4 w-4" />
      </a>
      <a href={fileUrl(kind, id, { download: true })} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="İndir">
        <Download className="h-4 w-4" />
      </a>
    </div>
  );
}

export function PreviewFrame({ kind, id, mime, page, height = 720 }: { kind: string; id: string; mime: string; page?: number; height?: number }) {
  if (kind === "version" && mime.endsWith("spreadsheetml.sheet")) return <SheetPreview key={id} url={fileUrl(kind,id)} />;
  if (mime.startsWith("image/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fileUrl(kind, id)} alt="Belge önizleme" className="w-full rounded-lg border border-slate-200 bg-slate-50 object-contain" style={{ maxHeight: height }} />;
  }
  if (mime === "application/pdf") {
    return <PdfPreview key={`${id}-${page}`} url={fileUrl(kind,id)} page={page} height={height} />;
  }
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-500">
      Bu dosya türü tarayıcıda önizlenemez.{" "}
      <a href={fileUrl(kind, id, { download: true })} className="ml-1 text-brand-700 underline">
        İndir
      </a>
    </div>
  );
}

export function Warn({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-sm text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
