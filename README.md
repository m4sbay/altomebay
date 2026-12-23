This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Admin database deployment

The admin now requires server-only `DATABASE_URL` for managed PostgreSQL/Neon; there is no runtime SQLite filesystem fallback. Keep the existing `ADMIN_PASSWORD_HASH`. Follow [the step-by-step Neon/Vercel migration guide](docs/neon-vercel-migration.md) before deploying the admin. Schema/import commands are explicit, not part of the build. Local SQLite and its backups remain migration sources and must not be deleted.

Production cutover is not yet verified: Neon setup, environment configuration and persistence across a Vercel redeploy still need to be completed. Run `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` for local validation.

## Admin price lookup

`/admin/cek-harga` adds private barcode/name search, per-product unit selection and `.xlsx` price/cost imports with a preview before applying. It uses only the main DAFTAR HARGA sheet for reference prices. See [usage, migration and verification](docs/admin-price-check.md) and the [PRD](docs/prd-admin-price-check.md). Apply migration 002 explicitly before releasing this feature; it has been tested on a separate Neon branch and is not yet deployed to production.
