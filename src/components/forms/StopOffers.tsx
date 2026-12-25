"use client";

import { useState } from "react";
import { call, usePrivateKey } from "@/components/kit/api";
import { Notice, RunForm } from "@/components/kit/ui";

/** One press, no sign-in. The private key stays after the # so it never reaches a server log. */
export function StopOffers() {
  const token = usePrivateKey();
  const [stopped, setStopped] = useState(false);
  if (token === null) return null;
  if (stopped) return <Notice kind="ok">Done. We will not send you flats again. You can still call us any time.</Notice>;
  if (!token) return <p>Open the link from our message to use this page, or call us and we will stop the messages.</p>;
  return (
    <>
      <p className="mb-6">Press the button and Ibhan stops writing to you about flats that are free.</p>
      <RunForm button="Stop the messages" run={async () => { await call("/api/v1/consent/stop", { token }); setStopped(true); }} />
    </>
  );
}
