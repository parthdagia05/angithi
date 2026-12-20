# Angithi web

React + Vite + TypeScript. Spec: `docs/07-frontend.md`. Contract: `docs/03-contract.md`.

```
cd web && npm i
cp .env.example .env.local    # VITE_USE_MOCK=true works with no backend
npm run dev                   # http://localhost:5173
npm run build                 # type-check + dist/
```

- `VITE_USE_MOCK=true` (or no `VITE_API_BASE`) uses `src/mockApi.ts`: 3 fake rooms, simulated CO series,
  and an escalation that advances 15 s / 15 s. Everything is flagged SIMULATED.
- Real API: set `VITE_API_BASE` to the `ApiBaseUrl` stack output and `VITE_USE_MOCK=false`.
- Routes: `/` house overview, `/rooms` and `/rooms/:id` room detail + simulator, `/check` photo check, `/family` (`?alert=<id>` deep link).
- Language toggle (English / Hindi) is in the header; strings live in `src/i18n.tsx`.

## Deploy (Amplify Hosting)
Live: https://main.d3qmmzhajwrl7l.amplifyapp.com (app `ember-watch`, id `d3qmmzhajwrl7l`, us-east-1, manual deploy).
`VITE_API_BASE` is baked in at build time from `web/.env.local`, so set it first, then run `tools/deploy_web.sh`.
The SPA rewrite rule is already configured on the app.
