# Running it for real

## Settings

Copy `.env.staging.example` or `.env.production.example`. Never commit the filled file.

| Setting | Needed | Purpose |
|---|---|---|
| `IPM_ENV` | Yes | `staging` or `production`. Production refuses to start without a real database and photo storage. |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public address. |
| `DATABASE_URL` | Production | PostgreSQL. |
| `IPM_VAULT_DIR` or the five `S3_*` values | Production | Private storage for photos and papers. |
| `CLIENT_ADDRESS_HEADER` | Depends on host | Visitor address for rate limits. |
| `ANTHROPIC_API_KEY` | No | Turns on the full assistant. |
| `RESEND_API_KEY`, `MAIL_FROM` | No | Emails the automatic messages. Without both, staff send every message. Run the worker every few minutes. |
| `ZOHO_*` | No | Copies enquiries to Zoho CRM. Without it every enquiry is still saved. |

A container build is in `Dockerfile`. With local storage, keep `/var/lib/ipm/vault` on a permanent disk.

## First staff account

On a new database, with `DATABASE_URL` and `NEXT_PUBLIC_SITE_URL` set:

```
pnpm admin:first "Your Name" you@example.com
```

Open the printed link within 48 hours and choose a password. The command refuses once a staff account exists. Staff invite everyone else from the desk.

If a manager is locked out, run the same command with `--reset` and their email. It prints a new password link and gives them manager access.

Staff have one of two levels. A manager handles logins, repairers, settings, history and erasing people. Daily work covers everything else on the desk.

## Update the database

1. Back up first.
2. With `DATABASE_URL` set, run `pnpm db:migrate`.
3. Open `/api/v1/health`. It should answer with status `ok`.

No hosted database has been set up or updated yet.

## Scheduled work

Run `pnpm worker:outbox` every few minutes. It adds rent due, frees expired holds, queues visit reminders, follow-up calls and messages for staff to send, and copies enquiries to the CRM.

## Backup and restore

`scripts/backup-restore.ts` provides `exportJsonSnapshot` and `restoreJsonSnapshot` for the database and stored files. It has no command of its own, so call it from a short script. Back up daily and try a restore every month.

## Going back

Redeploy the previous version. If data was damaged, restore the backup into a new database, check it, then point `DATABASE_URL` at it.
