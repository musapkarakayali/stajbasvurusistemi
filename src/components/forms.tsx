"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, Loader2, X } from "lucide-react";
import { btnClass, cx } from "./ui";
import type { ActionResult } from "@/lib/errors";

type Action = (prev: ActionResult<unknown> | null, form: FormData) => Promise<ActionResult<unknown>>;

export function SubmitButton({ children, variant = "primary", size = "md", className, name, value, disabled, confirm }: { children: ReactNode; variant?: Parameters<typeof btnClass>[0]; size?: "sm" | "md"; className?: string; name?: string; value?: string; disabled?: boolean; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending || disabled}
      className={cx(btnClass(variant, size), className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormMessage({ state, onClose }: { state: ActionResult<unknown> | null; onClose?: () => void }) {
  if (!state) return null;
  const ok = state.ok;
  const text = ok ? state.message : state.error;
  if (!text) return null;
  return (
    <div className={cx("animate-fade-in flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800")} role={ok ? "status" : "alert"}>
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
      <span className="flex-1 whitespace-pre-line">{text}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="opacity-60 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Sunucu aksiyonuna bağlı form. Sonucu formun üstünde gösterir, başarıda sayfayı yeniler
 * (sunucu verisi tazelenir) ve isteğe bağlı olarak formu sıfırlar / yönlendirir.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  redirectTo,
  onSuccess,
  messagePosition = "top",
  encType,
  keepModalOpen,
}: {
  keepModalOpen?: boolean;
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  redirectTo?: string;
  onSuccess?: () => void;
  messagePosition?: "top" | "bottom";
  encType?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const closeModal = useContext(ModalContext);
  useEffect(() => {
    if (!state) return;
    setVisible(true);
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
      if (closeModal && !keepModalOpen) closeModal();
      const data = (state as { data?: { redirect?: string } }).data;
      if (data && typeof data === "object" && data.redirect) router.push(data.redirect);
      else if (redirectTo) router.push(redirectTo);
      else router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const msg = visible ? <FormMessage state={state} onClose={() => setVisible(false)} /> : null;
  return (
    <form ref={ref} action={formAction} className={className} encType={encType}>
      {messagePosition === "top" && msg && <div className="mb-3">{msg}</div>}
      {children}
      {messagePosition === "bottom" && msg && <div className="mt-3">{msg}</div>}
    </form>
  );
}

/** Tek butonluk aksiyon (örn. "Onayla", "Yeniden dene"). */
export function ActionButton({ action, fields, children, variant = "secondary", size = "sm", confirm, className }: { action: Action; fields: Record<string, string>; children: ReactNode; variant?: Parameters<typeof btnClass>[0]; size?: "sm" | "md"; confirm?: string; className?: string }) {
  return (
    <ActionForm action={action} className={cx("inline-block", className)} messagePosition="bottom">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} size={size} confirm={confirm}>
        {children}
      </SubmitButton>
    </ActionForm>
  );
}

const ModalContext = createContext<(() => void) | null>(null);

export function Modal({ trigger, title, children, wide, triggerClassName }: { trigger: ReactNode; title: string; children: ReactNode | ((close: () => void) => ReactNode); wide?: boolean; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <span className={triggerClassName} onClick={() => setOpen(true)}>
        {trigger}
      </span>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className={cx("animate-fade-in max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")} role="dialog" aria-modal="true">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
              <button type="button" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" onClick={() => setOpen(false)} aria-label="Kapat">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <ModalContext.Provider value={close}>{typeof children === "function" ? children(close) : children}</ModalContext.Provider>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
