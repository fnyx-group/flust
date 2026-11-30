## What and why

<!-- The change, and the reason for it. Link the issue if there is one. -->

## Checks

- [ ] `pnpm typecheck`, `pnpm test:coverage`, `pnpm lint`, `pnpm knip`, `pnpm format:check` and `pnpm check:docs` pass
- [ ] Kotlin changed: `scripts/ktlint.sh` and the JVM tests pass
- [ ] Native code, the lists, the notices or the dependencies changed: the Android build of `native.yml` passes
- [ ] Docs, and a decision in `docs/decisions/` if needed, match the change
- [ ] Nothing leaves the device, and no personal data is in the tests, screenshots or logs
