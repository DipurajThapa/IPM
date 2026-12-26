"use client";

import { useRouter } from "next/navigation";
import { call } from "@/components/kit/api";
import { Act } from "@/components/kit/ui";

export function SignOut() {
  const router = useRouter();
  return <Act label="Sign out" run={async () => { await call("/api/v1/auth/logout", {}); router.refresh(); window.scrollTo(0, 0); }} />;
}
