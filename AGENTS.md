# Working on Heard

Heard is a social music discovery app built around recommendations from people you follow. The root `README.md` is a project showcase. Keep setup and agent instructions here.

## Repository layout

- `apps/web` is the React and TypeScript client. It uses Vite, React Router, and TanStack Query.
- `apps/api` is the Hono API on Cloudflare Workers. Supabase provides authentication and database access.
- `packages/types` contains shared API and client types. `supabase/templates` contains the tracked authentication email templates.

## Making changes

- Use the root npm workspace and keep changes focused. Follow the patterns in the files you touch and reuse existing components, services, and types.
- Update `@heard/types` and the affected API and web callers together when a shared contract changes. Regenerate `apps/api/src/types/database.types.ts` with `npm run db:types` when the Supabase schema changes.
- Keep server credentials in server-side bindings. Treat `VITE_` variables as public and keep credentials, session tokens, and one-time auth links out of source, fixtures, and logs.
- Use the API's `requireAuth` middleware and user-scoped Supabase client for protected operations. Preserve row-level security and ownership checks. Derive the acting user from the verified session.
- Preserve the intended routing across sign-in, onboarding, email confirmation, and password recovery. Keep provider and redirect settings in sync with any code or email template changes that depend on them.

## Deployment and optional uploads

- Set `CORS_ALLOWED_ORIGINS` in the deployment environment before running `npm run deploy:api` from the repository root. Use the actual HTTPS web origins, separated by commas, without paths or trailing slashes. The command validates the list and passes it to Wrangler as a Worker binding on each deploy.
- To enable profile photos, set `VITE_AVATAR_UPLOADS_ENABLED=true` in the web build or dev environment. Configure `AVATAR_UPLOAD_MODE` and `AVATAR_PUBLIC_BASE_URL` on the API first. For `allowlist` mode, set `AVATAR_UPLOAD_USER_IDS` to the permitted user IDs.

## Verification

- Run commands from the repository root. `npm run check` builds the web client and runs the web and API lint checks and API type check. `npm test` runs both test suites. Use `npm run test:web` or `npm run test:api` for a focused check.
- For auth changes, state which paths were verified and which still need an end-to-end check with Supabase email or an OAuth provider. Mention any dashboard changes required by the diff.

## Pull request reviews

- Prioritize actionable regressions introduced by the diff. Review authentication and authorization, user data exposure, API contract changes, and broken app flows before style concerns.
- Cite the changed file and line, explain when the issue occurs and its user impact, and suggest a correction when clear. Keep review comments focused on concrete findings.
