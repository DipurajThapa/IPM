"use client";

import { signIn } from "@/components/account/sign-in";
import { text } from "@/components/kit/api";
import { Field, RunForm } from "@/components/kit/ui";

export function SignInForm() {
  return (
    <RunForm button="Sign in" run={(d) => signIn(text(d, "email"), String(d.get("password")))}>
      <Field label="Email" name="email" id="login-email" type="email" required autoComplete="username" />
      <Field label="Password" name="password" id="login-password" type="password" required minLength={8} autoComplete="current-password" />
    </RunForm>
  );
}
