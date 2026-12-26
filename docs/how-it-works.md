# How Ibhan works

## People

| Who | Where they work | What they do |
|---|---|---|
| Visitor or renter | Public site, private visit link | Searches, books a visit, applies, asks the assistant |
| Owner | Owner page | Accepts the offer, sends proof, approves listings, tenants, renewals and repair prices |
| Tenant | Tenant page | Sees rent and deposit, reports repairs |
| Repairer | Vendor page | Sees assigned jobs, gives a time |
| Staff | Admin desk | Everything else |

## From owner to tenant

1. The owner asks Ibhan to manage a flat.
2. Staff send a written offer. The owner accepts it and sends proof of ownership.
3. Staff check the proof, record the agreement and visit the flat.
4. Staff write the listing. The owner approves it, and staff publish it.
5. A renter books a visit and applies.
6. Staff put the applicant to the owner. The owner says yes or no.
7. Staff record the move-in, then rent as it arrives.
8. Repairs: the tenant reports, staff get a price, the owner approves, the repairer comes.
9. Staff send a monthly report.
10. Notice, move-out and deposit settlement. The tenant's sign-in to the flat ends. Staff record the deposit given back.
11. After a visit finds the flat ready, it can be listed again.

## Business rules

- Every new tenant needs the owner's yes. So does a tenant who already lived there before Ibhan took over.
- Rent for a part month is charged by the day. The first rent is due on the move-in day.
- Every renewal needs the owner's yes.
- The fee for finding a tenant appears once, on its own line, on the first monthly report after move-in.
- The owner's approval of a listing covers its words, photos and price.
- Rent and deposit go straight to the owner by bank transfer. Ibhan only records them.
- Removed listing photos are kept, not erased.
- A listing never shows the flat or unit number.
- No repair date, finished work or bill before the owner says yes. One live bill per job.
- A repair the owner refuses, or that is no longer needed, is cancelled by staff.
- A replacement repairer's price needs a new yes.
- Money may be recorded up to 90 days before a tenancy starts.
- Staff choose who pays for a repair: the owner, the tenant or Ibhan. Costs are not split. A tenant pays only with a written reason from the agreement or what was agreed.
- When a tenant has paid an owner's repair, the owner approves the bill and it comes off the rent owed, then the coming months.
- At move-out, unpaid rent comes off the deposit and counts as paid. Whole months paid ahead go back with the deposit. Unused days of the month they left go back only if the owner says yes.
- A manager is told of a repair more than a day past its deadline. The tenant can reopen a closed repair for 7 days.
- A tenant gets one late-rent reminder covering everything owed, 1, 7 and 15 days after the latest month fell late.
- Photos, PDFs and receipts can be added to a repair, a tenancy and a monthly report by the people on that record. Whoever added a file, or staff, can remove it. A repairer sees the flat number only while an approved job is open. A new owner cannot open files from an earlier owner's time.

## Enquiries and consent

- Every public form needs the person's tick before their details are stored. The assistant asks first.
- A person who writes again joins their open enquiry, matched by phone or email and by name. A different name on the same phone gets its own enquiry, flagged for staff to check. Each enquiry gets its own CRM record, so one person can never overwrite another there.
- Nothing a stranger types replaces what is already recorded. New contacts and changed wishes go into the notes.
- Consent for an enquiry, visit or application covers only that. Offers about other flats need a second tick, which is never ticked for the person.
- Each yes and no is kept with its wording and date. Every offer message carries a link that stops them.
- Missed visits, unsuccessful applicants, former tenants and quiet enquiries appear on Today for a call.
- Staff can add a phone or walk-in enquiry, and correct or erase a person who has no running tenancy, ownership, open application or sign-in role.
- Applicants may attach up to three papers. Only staff can open them.

## Messages

The site writes visit messages, offers of matching flats, notes telling an owner, tenant or repairer that it is their turn, and short news for owners and tenants. The full list is in `test-matrix.md`. 
Automatic: visit messages, news, "your turn" notes and the first rent reminder. Manual: the second and third rent reminders, notice to leave and offers of flats. Automatic ones are emailed once an email account is connected; until then, and for anyone with only a phone number, staff send them by hand. Anything older than three days waits for staff.

## Assistant

"Ask Ibhan" answers from the published listings and can book a visit or save an enquiry. With `ANTHROPIC_API_KEY` set it uses Claude. Without it, it answers known questions and passes the rest to staff.
