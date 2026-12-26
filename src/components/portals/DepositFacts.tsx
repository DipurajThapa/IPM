import { Facts } from "@/components/kit/ui";
import { rupees } from "@/components/kit/words";

interface Deposit { deposit_received_paise: number; deposit_deducted_paise: number; deposit_disputed_paise: number; deposit_to_return_paise: number; advance_due_back_paise: number; unused_rent_paise: number; unused_rent_status: string | null }

/** What was paid, what came off and what goes back. The owner and the tenant read the same figures. */
export function DepositFacts({ t, back }: { t: Deposit; back: string }) {
  const disputed = Number(t.deposit_disputed_paise);
  return <Facts rows={[["Deposit paid", rupees(t.deposit_received_paise)], ["Taken off", rupees(t.deposit_deducted_paise)], ...(disputed ? [["Not agreed yet", rupees(disputed)] as const] : []), ...(Number(t.advance_due_back_paise) ? [["Rent paid ahead, going back", rupees(t.advance_due_back_paise)] as const] : []), ...(t.unused_rent_status === "waiting" ? [["Unused rent, waiting for the owner", rupees(t.unused_rent_paise)] as const] : t.unused_rent_status === "declined" ? [["Unused rent the owner keeps", rupees(t.unused_rent_paise)] as const] : []), [back, rupees(t.deposit_to_return_paise)]]} />;
}
