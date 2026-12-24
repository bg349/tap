import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { button, card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { ResetForm } from "../auth/ResetForms";

export const metadata: Metadata = { title: "New password · Tap" };

export default function ResetPasswordPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <h1 className="mt-14 text-4xl leading-[1.05] font-semibold tracking-tight">Set a new password.</h1>
      <Suspense>
        <ResetBody />
      </Suspense>
    </main>
  );
}

async function ResetBody() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return (
    <>
      {data.user ? (
        <ResetForm />
      ) : (
        <div className={`${card} mt-10`}>
          <p className="text-[var(--muted)]">This reset link has expired or was already used. Request a fresh one.</p>
          <Link href="/forgot-password" className={`${button} mt-4 flex w-full items-center justify-center`}>Send a new link</Link>
        </div>
      )}
    </>
  );
}
