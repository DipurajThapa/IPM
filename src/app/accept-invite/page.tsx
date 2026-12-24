import type { Metadata } from "next";
import { ChoosePassword } from "@/components/account/ChoosePassword";

export const metadata: Metadata = { title: "Choose your password", robots: { index: false }, referrer: "no-referrer" };

export default function AcceptInvitePage() {
  return (
    <div className="mx-auto max-w-[560px] px-4 py-14 sm:px-6 lg:py-20">
      <h1 className="text-4xl font-bold">Choose your password</h1>
      <ChoosePassword />
    </div>
  );
}
