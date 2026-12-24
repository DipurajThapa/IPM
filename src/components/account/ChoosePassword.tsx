"use client";

import Link from "next/link";
import { signIn } from "@/components/account/sign-in";
import { call, usePrivateKey } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Field, RunForm } from "@/components/kit/ui";
import { SITE } from "@/config/site";

export function ChoosePassword() {
  const token = usePrivateKey();
  if (token === null) return <p role="status" className="mt-3 text-lg text-muted">Loading</p>;
  if (!token) {
    return (
      <p className="mt-3 text-lg text-muted">
        Open the full link that Ibhan sent you. Part of it is missing here. If you already chose a password, <Link href="/account" className={LINK}>sign in</Link>.
        For a new link, call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.
      </p>
    );
  }
  async function save(d: FormData) {
    const password = String(d.get("password"));
    if (password !== d.get("again")) throw new Error("The two passwords are not the same. Type them again.");
    const { email } = await call<{ email: string }>("/api/v1/auth/accept-invite", { token, password });
    await signIn(email, password);
  }
  return (
    <>
      <p className="mb-8 mt-3 text-lg text-muted">Next time you sign in with your email and this password.</p>
      <RunForm button="Save and open my page" run={save}>
        <Field label="New password" name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" hint="At least 8 characters" />
        <Field label="Type it again" name="again" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
      </RunForm>
    </>
  );
}
