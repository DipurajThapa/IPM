# Ibhan property management

Website and staff system for Ibhan, Joka, Kolkata. Owners hand over their flats, renters find and visit them, tenants and repairers use their own pages, and staff run everything from one desk.

## Run it on your computer

Needs Node 22 or later and pnpm. No database server is needed: without `DATABASE_URL` the site keeps its data in `.pglite/`.

```
pnpm install
pnpm dev
```

The site is at http://localhost:3000.

## Check it

```
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

`test:e2e` needs Microsoft Edge and a finished build. It adds made-up accounts to the local database.

## Built with

Next.js (App Router), React, TypeScript, Tailwind, zod, PostgreSQL (PGlite locally). One application serves the public site, the signed-in pages and the `/api/v1` routes. Database changes are the numbered files in `db/migrations`.

## More

- [How it works](docs/how-it-works.md): who does what, and the business rules.
- [Running it for real](docs/runbook.md): settings, backup, going live.
- [Tests](docs/testing.md): what each test file covers.
- [Open items](docs/open-items.md): known gaps and decisions still to make.
