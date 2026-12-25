# Contributing

Thanks for your interest in Dog Breed Explorer.

## Setup

```bash
nvm use            # Node 22.14 (see .nvmrc)
npm install
cp .env.example .env
npm run android    # or: npm run ios / npm run web
```

## Before opening a pull request

All three checks must pass (they also run in CI):

```bash
npm run typecheck
npm run lint
npm test
```

## Guidelines

- TypeScript strict mode; avoid `any` (enforced by ESLint).
- Keep API data validation in `src/api/mappers.ts`; screens should only see typed models.
- Database writes go through `src/db/writeQueue.ts` so they stay serialized.
- Add or update tests in `src/__tests__/` for behaviour changes.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`).
