
# Contributing

Thank you for your interest in contributing!

FangYuan is an open-source Astro theme derived from Fuwari and maintained as an independent project. The repository is public, but it is still primarily maintained as a small personal project, so focused changes are easier to review than broad redesigns.

## Before You Start

If you plan to make major changes (especially new features or design changes), please open an issue or discussion before starting work. This helps ensure your effort aligns with the project's direction.

## Submitting Code

Please keep each pull request focused on a single purpose. Avoid mixing unrelated changes in one PR, as this can make reviewing and merging code more difficult.

Please use the [Conventional Commits](https://www.conventionalcommits.org/) format for your commit messages whenever possible. This keeps our history clear and consistent.

Branch from `develop` for new features and open pull requests against it. Release fixes, the package version, and the changelog are finalized on `develop`. Maintainers then open a pull request from `develop` to `main` and tag the merge commit after the mainline checks pass. See [the project standard](PROJECT_STANDARD.md) for versioning.

Use the Aube version in `package.json` under `devEngines.packageManager`. Run `aube install --frozen-lockfile` to install dependencies. For dependency updates, review the changes to `package.json` and `aube-lock.yaml` together, including updates proposed by bots.

Before running the browser suite for the first time, install Chromium with `aube exec playwright install chromium`. Run the checks that match your change before submitting code.

```bash
aube run check
aube run check:svelte
aube run lint
aube run build
```

`aube run check` syncs Astro types and runs TypeScript 7 on scripts and templates. It loads the Astro and Svelte content mappers as executable code. Review changes to these dependencies before running checks in an unfamiliar checkout. After sync, `aube run type-check` runs just the type checker.

For behavior changes, also run the relevant Node or Playwright tests. `aube run test` is the default fast entry and delegates to the Node behavior suite with the test runner's default file-level concurrency. Use `aube run test:build` when the change touches build integration behavior. It prepares six successful artifacts and three expected failures with isolated output/cache directories, reuses each successful artifact across its assertions, and serializes only artifact preparation because Astro still writes a shared generated `.astro/` directory. It also verifies GitHub snapshot refresh and fallback across repeated builds that reuse the content cache. `aube run test:system` combines the fast suite, build matrix, and core browser regression for system-level changes. Screenshot comparisons stay local and are excluded from the system suite. Font assets come from the installed `@fontsource` packages through Astro's local provider, so builds must not depend on CDN access or a prewarmed download cache.

If `aube run lint` reports fixable Biome diagnostics, run:

```bash
aube run format
aube run lint
```
