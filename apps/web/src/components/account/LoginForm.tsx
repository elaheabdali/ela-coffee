"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { isValidIranianPhone } from "@ela-coffee/i18n";
import { useRouter } from "@/i18n/navigation";

/**
 * Customer sign-in form (Phase 3): two steps in one card.
 * 1) Phone → POST /api/auth/request-otp. In demo mode the response
 *    carries the code and it is shown in a clearly-labelled demo
 *    hint box (no SMS provider is wired yet — lib/customer-auth).
 * 2) Code → POST /api/auth/verify-otp; the API sets the session
 *    cookie and the client navigates to the account dashboard.
 * Errors stay generic on purpose: a 401 never says whether the code
 * was wrong, expired or burned.
 */
export function LoginForm() {
  const t = useTranslations("account");
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onRequestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!isValidIranianPhone(phone)) {
      setError(t("phoneInvalid"));
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      if (response.status === 429) {
        setError(t("rateLimited"));
        return;
      }
      if (response.status === 400) {
        setError(t("phoneInvalid"));
        return;
      }
      if (!response.ok) throw new Error(`OTP request failed: ${response.status}`);
      const data = (await response.json()) as { demoCode?: string };
      setDemoCode(data.demoCode ?? null);
      setStep("code");
    } catch {
      setError(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  async function onVerifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      if (response.status === 401) {
        setError(t("invalidCode"));
        return;
      }
      if (response.status === 429) {
        setError(t("rateLimited"));
        return;
      }
      if (!response.ok) throw new Error(`OTP verify failed: ${response.status}`);
      router.push("/account");
      router.refresh();
    } catch {
      setError(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  const inputClass =
    "rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const buttonClass =
    "rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-60";

  if (step === "phone") {
    return (
      <form onSubmit={(event) => void onRequestCode(event)} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="account-phone" className="text-sm font-semibold">
            {t("phoneLabel")}
          </label>
          <input
            id="account-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
            className={inputClass}
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? t("sendingCode") : t("sendCode")}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={(event) => void onVerifyCode(event)} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("codeSentTo", { phone })}</p>
      {demoCode ? (
        <div
          data-testid="otp-demo-hint"
          className="rounded-2xl border border-dashed border-border bg-secondary px-4 py-3 text-sm"
        >
          <span className="font-semibold">{t("demoHintTitle")}: </span>
          {t("demoHintBody", { code: demoCode })}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-code" className="text-sm font-semibold">
          {t("codeLabel")}
        </label>
        <input
          id="account-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          required
          className={inputClass}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? t("verifying") : t("verify")}
      </button>
      <button
        type="button"
        onClick={() => {
          setStep("phone");
          setCode("");
          setDemoCode(null);
          setError(null);
        }}
        className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {t("changeNumber")}
      </button>
    </form>
  );
}
