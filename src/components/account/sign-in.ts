import { call } from "@/components/kit/api";
import { pagesFor } from "@/config/my-pages";

/** Signs in, then opens the person's own page. Someone with several pages gets the list. */
export async function signIn(email: string, password: string): Promise<void> {
  await call("/api/v1/auth/login", { email, password });
  const { grants } = await call<{ grants: { role: string }[] }>("/api/v1/auth/me");
  const pages = pagesFor(grants.map((g) => g.role));
  window.location.assign(pages.length === 1 ? pages[0].href : "/account");
}
