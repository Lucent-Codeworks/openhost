## Code style
- Don't write comments that restate what the code already says.
- Comment only the "why" when something isn't obvious: workarounds,
  counterintuitive decisions, constraints from an external API.
- No section-divider comments like `// --- Helpers ---`.
- Don't leave comments describing the change you just made.
## Apps
- `apps/dokploy-next` is frozen as of 2026-12-08. Make UI and server changes
  in `apps/dokploy` only; don't mirror them into `apps/dokploy-next`.
- The UI is being migrated to a console-style shell behind a per-browser
  toggle (`src/lib/ui-mode.ts`, cookie `openhost-ui`). New console screens
  live in `apps/dokploy/src/components/console/`.
