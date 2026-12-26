# Audit test matrix

26 December 2026. Independent testers ran made-up business cases against a throwaway database. No real person, payment or message was used.

**Result column:** *Passed* means an independent recheck or a test in `pnpm test` showed the fix working. *Fixed, checked by me* means no independent tester has rechecked it.

## Money and rent

| Scenario | Expected | Before | Fix | Result |
|---|---|---|---|---|
| Repair marked as the tenant's or Ibhan's cost | Owner not charged | Owner charged | Kept off the owner's report | Passed |
| Rent payment sent with another flat | Refused | Filed on that flat | Flat taken from the tenancy | Passed |
| Second bill for one job, any number or letter case | Refused | Accepted | One live bill per job | Passed |
| Bill for work with no approved price | Refused | Accepted | Owner's yes required to finish and to bill | Passed |
| Bank reference with a stray space | One payment | Two | Reference trimmed | Passed |
| Same reference for other money, or for rent and deposit | Refused | Recorded or silently dropped | Checked across both | Passed |
| Money dated more than 90 days before the tenancy | Refused | Accepted | Refused | Passed |
| Report for a month before Ibhan managed the flat | Refused | Created | Refused | Passed |
| Admin overdue figure with a future month charged | Unchanged | Included it | Only past due dates, India date | Fixed, checked by me |
| Owner opens the bill behind a deduction | Allowed | Refused | Allowed once ownership is proved | Passed |
| Undone payment in the history trail | Filed under the tenancy | Unfiled | Filed | Passed |

## Repairs and repairers

| Scenario | Expected | Before | Fix | Result |
|---|---|---|---|---|
| Repairer gives a date or says done before the owner's yes | Refused | Accepted | Refused; saying no is still allowed | Passed |
| Repair the owner refused, or no longer needed | Staff can cancel | Stuck open | "Cancel this repair" added | Passed (button not seen on screen) |
| Replacement repairer | New price approval | Inherited old one | Old price withdrawn | Passed |
| Finished or billed job sent back | Refused | Accepted | Refused | Passed |
| Work sent back for another visit | Repairer can book it | Refused | Allowed, told each time | Passed |
| Close or re-close a repair | Once, note kept | Note overwritten | Refused | Passed |
| New job on a closed repair or wrong flat | Refused | Accepted | Refused | Passed |
| Same problem sent twice while open | One repair, higher urgency kept | Two | Joined | Passed |
| Change who pays, then reopen | Deadline sensible | Late became on time | Counted from report date; restarts on reopen | Passed |
| New repairer name sent twice | One firm, one job | Two | Existing firm reused | Passed |
| Overdue or emergency repair | Stands out | No sign | "Overdue" or "Emergency" on the to-do | Fixed, checked by me |

## Access, records and duplicates

| Scenario | Expected | Before | Fix | Result |
|---|---|---|---|---|
| Move-in using another flat's agreement or visit | Refused | Accepted | Refused | Passed |
| Activate a replaced offer; end management for a non-owner | Refused | Accepted | Refused | Passed |
| Same owner added twice | One record, proof kept | Two | One | Passed |
| Two listing drafts for one flat | One | Two | Refused | Passed |
| Old visit used to mark an emptied flat ready, or completed twice | Refused | Accepted | Refused | Passed |
| Decided identity check changed | Refused | Accepted | Refused | Passed |
| Enquiry turned into a person twice, merged in a circle, or moved after closing | Refused or one record | Accepted | Guarded | Passed |
| Application whose papers failed to save, sent again | Saved with papers | Refused, papers lost | Incomplete one set aside | Passed |
| Repairer lists other firms | Own only | All | Own only | Passed |
| Removed staff opens a paper they uploaded | Refused | Opened | Upload alone gives no access | Passed |
| Expired repairer access | Refused | Accepted on some routes | Expiry checked | Fixed, checked by me |
| Text where a rule needs a number; badly formed ID | Clear refusal | Server error | Refused | Passed |
| Update on records that already hold doubles | Site starts | Would have failed | Index skipped with a warning | Passed |

## Blog

| Scenario | Expected | Before | Fix | Result |
|---|---|---|---|---|
| Site map after hide or publish | Matches live guides | Stale | Built from live guides | Passed |
| Two guides saved with one title at once | One saved, one told | One overwritten | Refused | Passed |
| Hide and show again | First date kept | Reset | Kept | Passed |
| Edit a guide | Search engines see the change | Old date | Updated date sent | Fixed, checked by me |
| Share a guide link | Its own picture | Site default | Its own picture and summary | Fixed, checked by me |
| Date near midnight | India date | Server date | India date | Fixed, checked by me |
| Text after a list; web, email and bracketed links | Shown correctly | Broken | Corrected | Fixed, checked by me |
| Claims called "verified" with no source | Not claimed | Claimed | Word removed | Fixed, checked by me |

## Messages: what triggers what

All messages are written by the site and sent by staff from Today with a WhatsApp or email button. They are written when the desk is opened or the scheduled worker runs. A message that stops being true leaves the list. The accountable person is whoever works Today.

| Trigger | To | Type | When |
|---|---|---|---|
| Offer, listing, applicant, renewal or repair price waiting | Owner | Approval | Until answered |
| Owner approved a price; work sent back | Repairer with a login | Action | Until booked |
| Rent past due | Tenant | Reminder | 1, 7 and 15 days late, one message for all months |
| Repair a day past its deadline | Manager | Escalation | Once per deadline |
| Tenant-paid bill waiting | Owner | Approval | Until answered |
| Application received | Applicant | Confirmation | Listed for a week |
| Repair visit booked | Tenant | Confirmation | Until the visit |
| Repair closed | Tenant | Confirmation | Listed for a week |
| Monthly report ready | Owner | News | Listed for a week |
| Renewal agreed | Tenant | Confirmation | Listed for a week |
| Tenant gave notice | Owner | Alert | Listed for a week |
| Visit booked, moved or cancelled | Renter | Confirmation | Immediately |
| Visit within a day | Renter | Reminder | Dropped once the visit starts |
| Flat matching a saved wish | Renter who agreed | Offer | While free |

Not covered: a failed send cannot be marked, nothing retries, and nothing escalates.

## Business rules decided 26 December 2026

| Scenario | Expected | Result |
|---|---|---|
| Tenant paid an owner's repair | Nothing moves until the owner says yes; then off the rent and on the report | Tested |
| Move-out with rent unpaid | Taken from the deposit, shown as paid | Tested |
| Move-out with rent paid ahead | Whole months go back; unused days only on the owner's yes | Tested |
| Files on a repair or tenancy | Only the people on that record can open or add them | Tested |
| Automatic and manual messages | Second rent chase, notice and flat offers wait for staff | Sorting tested; real email not tested |
| Closed repair not fixed | Only the tenant or staff reopen; tenant within 7 days | Tested (the 7-day limit is not tested) |
| Late rent and late repair | One reminder per tenant; manager told | Tested (days 7 and 15 are not tested) |

## Open: waiting for a business decision

| Item | Today |
|---|---|
| Monthly report after unused rent is given back late | Rent and our fee can show below zero, with no note saying why |
| A new owner of a flat | Earlier files are closed to them; the earlier tenancy and repair lines still show |
| Deposit arriving after move-out | Refused |
| One transfer for this month and next | Refused when this month is chosen; choose the later month |
| Closing a repair with no bill file | Allowed |
| Edits to a live guide, preview, scheduling, rich text, image upload, tags, authors, FAQs | Not built |
| Diamond Park: houses or gated society | The site says both |

## Open: missing or weak

- The site does not write rent receipts itself, and tenants see monthly totals, not each payment.
- A removed file is hidden, not destroyed. The signed rent agreement stays when a person is erased.
- A wrong deposit return or fee-paid entry cannot be undone, and a disputed deposit cannot be settled.
- An undone payment drops out of the desk history.
- A repairer with no login gets no message.
- Adding keys or a visit twice at the very same moment makes two records. The screen locks its button.
- Hidden guides can still be linked from other guides.
- Some guide statements have no source, including tax and police points.

## Not tested

- A real hosted PostgreSQL database, especially two actions at the same instant.
- Real WhatsApp or email delivery, live Zoho and live file storage.
- The changed screens by eye, on phone or desktop.
