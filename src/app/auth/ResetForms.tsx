"use client";

import Link from "next/link";
import { useActionState } from "react";
import { button, card, input, label } from "@/components/ui";
import { requestPasswordReset, updatePassword } from "./actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  if (state?.notice) {
    return (
      <div className={`${card} mt-10`}>
        <div className="font-semibold">Check your email</div>
        <p className="mt-2 text-[var(--muted)]">{state.notice}</p>
        <Link href="/login" className="mt-4 inline-block text-sm font-medium underline underline-offset-4">Back to sign in</Link>
      </div>
    );
  }
  return (
    <form action={action} className={`${card} mt-10 space-y-5`}>
      <div>
        <label htmlFor="email" className={label}>Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" defaultValue={state?.values?.email} className={`${input} mt-2`} />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[var(--loss)]">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${button} w-full`}>{pending ? "One moment…" : "Send reset link"}</button>
      <p className="text-center text-sm text-[var(--muted)]">
        <Link href="/login" className="font-medium text-[var(--fg)] underline underline-offset-4">Back to sign in</Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className={`${card} mt-10 space-y-5`}>
      <div>
        <label htmlFor="password" className={label}>New password</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className={`${input} mt-2`} />
        <p className="mt-2 text-xs text-[var(--muted)]">At least 8 characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className={label}>Confirm new password</label>
        <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className={`${input} mt-2`} />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[var(--loss)]">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${button} w-full`}>{pending ? "One moment…" : "Save new password"}</button>
    </form>
  );
}
