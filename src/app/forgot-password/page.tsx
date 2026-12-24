import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { ForgotForm } from "../auth/ResetForms";

export const metadata: Metadata = { title: "Reset password · Tap" };

export default function ForgotPasswordPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <h1 className="mt-14 text-4xl leading-[1.05] font-semibold tracking-tight">Forgot your password?</h1>
      <p className="mt-3 text-[var(--muted)]">Enter your email and we&apos;ll send you a link to set a new one.</p>
      <ForgotForm />
    </main>
  );
}
