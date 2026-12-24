import type { DbClient } from "@/db/client";
import { askBasic } from "@/lib/assistant/basic";
import { askClaude, type ChatMessage, type Send } from "@/lib/assistant/claude";
import type { FlatCard } from "@/lib/assistant/flats";
import type { Outcome, ToolContext } from "@/lib/assistant/tools";
import type { RenterNeeds } from "@/lib/renter-needs";

export interface AssistantAnswer { reply: string; flats: FlatCard[]; visit: Outcome["visit"]; saved: boolean; needs: RenterNeeds; passOn: boolean }

/** Claude when it is set up, our own search and answers when it is not or when it fails. */
export async function answerVisitor(db: DbClient, chat: ChatMessage[], how: { correlationId: string; send: Send | null }): Promise<AssistantAnswer> {
  const outcome: Outcome = { flats: [], visit: null, saved: false, needs: {} };
  const ctx: ToolContext = { db, correlationId: how.correlationId, outcome };
  let said: { reply: string; passOn: boolean } | null = null;
  if (how.send) {
    try {
      said = await askClaude(how.send, chat, ctx);
    } catch {
      console.error(JSON.stringify({ level: "error", service: "assistant", correlationId: how.correlationId, message: "The AI service did not answer." }));
      // A visit or enquiry made before the failure is real, so say so and do not start again.
      if (outcome.saved) said = { reply: outcome.visit ? "Your visit is booked. The details are below." : "Your details are saved. A person from Ibhan will call you.", passOn: false };
    }
  }
  said ??= await askBasic(chat, ctx);
  return { ...outcome, ...said };
}
