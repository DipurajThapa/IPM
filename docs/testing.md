# Tests

`pnpm test` runs on a throwaway local database. `pnpm test:e2e` drives a built site in Microsoft Edge. All people and flats are made up.

| File in `tests/` | What it covers |
|---|---|
| `access-and-storage.test.ts` | Invitations, who may see what, removing access, private files, audit trail |
| `enquiry-and-onboarding.test.ts` | Enquiries, duplicates, ownership checks, agreements, backup |
| `journeys.test.ts` | Owner, renter and repairer journeys from offer to letting again |
| `full-lifecycle.test.ts` | One flat from readiness to move-out |
| `five-flats.test.ts` | Five flats across all roles, verification consent |
| `operations.test.ts` | Keys, remediation, triage, preventive visits, exports, rules |
| `money-and-tenancy-rules.test.ts` | Earlier tenants, payments and undo, renewal and notice, deposits |
| `follow-up-and-consent.test.ts` | Permission for offers, stopping, follow-up calls, erasing a person |
| `rules.test.ts` | Part-month rent, dates, unit numbers, owners with several flats |
| `public-forms-safety.test.ts` | What a stranger can and cannot do through public forms |
| `audit-fixes.test.ts` | Faults found by the December audit |
| `assistant.test.ts` | The assistant, with and without the AI service |
| `web-api.test.ts` | The whole journey over the web routes, including refusals |
| `e2e/browser.spec.ts` | Public pages, the four signed-in areas, and a renter on a phone |

Not tested: real WhatsApp or email sending, live Zoho, live cloud file storage, a hosted database.
