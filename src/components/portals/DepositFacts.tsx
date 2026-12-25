import { Facts } from "@/components/kit/ui";
import { rupees } from "@/components/kit/words";

interface Deposit { deposit_received_paise: number; deposit_deducted_paise: number; deposit_disputed_paise: number; deposit_to_return_paise: number }

/** What was paid, what came off and what goes back. The owner and the tenant read the same figures. */
export function DepositFacts({ t, back }: { t: Deposit; back: string }) {
  const disputed = Number(t.deposit_disputed_paise);
  return <Facts rows={[["Deposit paid", rupees(t.deposit_received_paise)], ["Taken off", rupees(t.deposit_deducted_paise)], ...(disputed ? [["Not agreed yet", rupees(disputed)] as const] : []), [back, rupees(t.deposit_to_return_paise)]]} />;
}
