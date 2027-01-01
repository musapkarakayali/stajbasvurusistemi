"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { btnClass } from "@/components/ui";
import { loginAction } from "./actions";
import { DemoAccounts } from "./demo-accounts";

export function LoginForm({ starters }: { starters: {email:string; count:number}[] }) {
  const [result, submit, pending] = useActionState(loginAction, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [edited, setEdited] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const error = !edited && !pending && result && !result.ok ? result.error : null;

  useEffect(() => {
    if (result && !result.ok) {
      setEdited(false);
      setPassword("");
      setVisible(false);
      passwordInput.current?.focus();
    }
  }, [result]);

  return (
    <>
      <form action={submit} aria-busy={pending} className="mt-6 space-y-4">
        <div>
          <label htmlFor="login-email" className="label">E-posta</label>
          <input id="login-email" name="email" type="email" required autoComplete="username"
            placeholder="ad.soyad@ogr.demo.edu.tr" className="input" value={email} readOnly={pending}
            onChange={e => { setEmail(e.target.value); setEdited(true); }} />
        </div>
        <div>
          <label className="label" htmlFor="login-password">Parola</label>
          <div className="relative">
            <input id="login-password" ref={passwordInput} name="password" required type={visible ? "text" : "password"}
              autoComplete="current-password" className="input pr-11" value={password} readOnly={pending}
              aria-describedby={error ? "login-error" : undefined}
              onChange={e => { setPassword(e.target.value); setEdited(true); }} />
            <button type="button" disabled={pending} onClick={() => setVisible(!visible)}
              aria-label={visible ? "Parolayı gizle" : "Parolayı göster"}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-slate-500 hover:text-brand-700">
              {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>
        {error && <p role="alert" id="login-error" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button type="submit" ref={submitButton} disabled={pending} className={btnClass("primary") + " w-full"}>
          {pending ? <Loader2 className="animate-spin" size={17} /> : <LogIn size={17} />}
          <span aria-live="polite">{pending ? "Giriş yapılıyor…" : "Giriş yap"}</span>
        </button>
      </form>
      <DemoAccounts starters={starters} disabled={pending} selected={email} onSelect={(address, secret) => {
        setEmail(address);
        setPassword(secret);
        setVisible(false);
        setEdited(true);
        submitButton.current?.focus();
      }} />
    </>
  );
}
