## Code style
- Don't write comments that restate what the code already says.
- Comment only the "why" when something isn't obvious: workarounds,
  counterintuitive decisions, constraints from an external API.
- No section-divider comments like `// --- Helpers ---`.
- Don't leave comments describing the change you just made.
## Apps
- `apps/dokploy-next` is frozen as of 2026-12-08. Make UI and server changes
  in `apps/dokploy` only; don't mirror them into `apps/dokploy-next`.
- The UI is built on Cloudscape (`@cloudscape-design/components`) and the
  console is the only view; the classic shadcn UI and its toggle are gone.
  Don't add shadcn, Radix, sonner or `~/components/ui/*` back.
- Shared console pieces live in `apps/dokploy/src/components/console/`
  (shell, ResourceTable, Wizard, `notify()`, `useFollow()`) and form fields
  bound to react-hook-form in `apps/dokploy/src/components/kit/`. Conventions
  are in `kit/README.md`.
- Tailwind's preflight still loads and can override Cloudscape defaults (it
  broke table padding via `border-collapse`). If a Cloudscape component looks
  wrong, check `src/globals.css` and the preflight resets first.
## Branding
- User-facing text says "openhost", never "Dokploy". Internal names that
  existing installs depend on stay as they are: `dokploy-network`,
  `/etc/dokploy`, the `dokploy` service, package and component names.
