<!--
Copyright (c) 2026-2027 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE.txt file in the project root directory for details.
-->

# Testing strategy

Axion Notes should use a layered testing structure. Fast tests should sit close to the code they verify, while slower end-to-end tests should be reserved for full app confidence before release.

This document describes the intended structure only. It does not mean every layer is already wired.

## Directory structure

```text
tests/
  unit/
    shared/
    react/
    electron/

  integration/
    shared/
    react/
    electron/

  fuzz/
    electron/

  e2e/
    desktop/
    web/

  fixtures/
    notes/
      plaintext/
      encrypted-v1/
      corrupted/
      migration/
    settings/
    security/

  utils/
```

## Unit tests

Unit tests verify small pieces of logic in isolation. They should be fast, deterministic, and should avoid launching the app.

Examples:

- password strength estimation
- brute-force cooldown calculations
- lock delay helpers
- encryption metadata validators
- storage format version checks
- React component button/field state with mocked APIs
- Electron service behavior with temporary files

Suggested location:

```text
tests/unit/shared/
tests/unit/react/
tests/unit/electron/
```

## Integration tests

Integration tests verify multiple internal pieces working together, without necessarily driving the full app UI.

Examples:

- `NoteService` writes and reads encrypted notes using `EncryptionService`
- encryption migration converts plaintext notes into encrypted `.note` files and a manifest
- decryption migration restores plaintext notes only after verification
- Security settings opens the password dialog and updates local UI state
- lock state updates menu/shortcut availability through mocked Electron APIs

Suggested location:

```text
tests/integration/shared/
tests/integration/react/
tests/integration/electron/
```

## End-to-end tests

End-to-end tests drive the app as a user would. These are slower and more fragile, so they should cover important flows rather than every small edge case.

Desktop examples:

- enable lock screen
- set password
- lock and unlock notes
- enable encryption
- restart app and unlock encrypted notes
- use Secure Lock
- verify locked renderer does not receive plaintext notes

Web examples:

- create, edit, delete, and reorder notes
- confirm desktop-only security features do not appear in the web app

Suggested location:

```text
tests/e2e/desktop/
tests/e2e/web/
```

## Fuzz tests

Fuzz tests use randomized inputs and larger sample counts to look for failures
outside the hand-written test matrix. They are intentionally separate from the
ordinary unit and integration suites, so they do not slow each commit.

They must report a reproducible fast-check seed and path when they fail. A
reproduced failure should be promoted into the relevant deterministic unit or
integration suite; “regression” is a test characteristic, not a separate
runnable target.

The scheduled workflow runs at 3 AM UTC each day. The same suite can be run
locally, optionally with a fixed seed and larger case counts:

```text
npm run test:fuzz
AXION_NOTES_FUZZ_SEED=12345 npm run test:fuzz
AXION_NOTES_FUZZ_RUNS=10000 AXION_NOTES_FUZZ_STORAGE_RUNS=200 npm run test:fuzz
```

Fuzz runs write JSON and self-contained HTML reports to `test-results/fuzz/`.
The HTML report opens directly in a browser; it does not require a preview server.
Scheduled and manually dispatched runs publish that directory as a 30-day
GitHub Actions artifact and add a pass/fail summary to the workflow run.
Failure details include fast-check's reproduction seed and shrink path.

## Fixtures

Fixtures are prepared test data reused by tests.

Examples:

- plaintext note files
- encrypted note files
- encrypted manifests
- corrupted storage records
- lock settings
- password and encryption metadata records

Fixtures should live under:

```text
tests/fixtures/
```

Tests should copy fixtures into a temporary app-data directory before modifying them. Fixture files should not be changed in place during a test run.

## Utils

Utils are shared test utilities.

Examples:

- render helpers for React components
- fake `window.api` factories
- temporary app-data directory helpers
- Electron app launch helpers
- encryption fixture builders
- fake timer helpers

Suggested location:

```text
tests/utils/
```

## Tooling direction

The preferred direction is:

- unit tests: Vitest
- React tests: Vitest with Testing Library
- Electron service tests: Vitest running main-process modules directly where possible
- desktop E2E tests: Playwright with Electron support
- web E2E tests: Playwright on Chromium, Firefox, and WebKit
- release checks: selected Playwright and integration tests

Vitest coverage uses the V8 provider and reports against the application and Electron source. It does not include Playwright E2E coverage.

## Commands

The initial test framework scripts are:

```text
npm run test:unit
npm run test:unit:watch
npm run test:integration
npm run test:fuzz
npm run test:coverage
npm run test:e2e
npm run test:e2e:desktop
npm run test:e2e:web
```

`npm run test:coverage` runs the unit and integration suites, prints a terminal summary, and writes HTML and LCOV reports to `test-results/coverage/`. Open `test-results/coverage/index.html` to browse the HTML report. It deliberately excludes the separately scheduled fuzz suite.

`npm run test:e2e:web` runs each web E2E test on Chromium, Firefox, and WebKit. CI runs those browser projects independently so a failure identifies the affected browser. WebKit provides engine-level Safari coverage; it is not the macOS Safari application itself.

The suites are allowed to pass when empty while the framework is being introduced.

## GitHub Actions

The build workflow builds the app and runs unit and integration tests on every push, pull request, and manual run. The trigger determines the E2E coverage and whether the workflow creates distribution packages.

| Trigger | Desktop E2E | Web E2E | Distribution |
| --- | --- | --- | --- |
| Branch push, pull request, or non-release tag | Ubuntu | Chromium | None |
| Manual build or `release-tag/*` push | Ubuntu, macOS, Windows | Chromium, Firefox, WebKit | Web ZIP, macOS ARM64 and x64, Windows x64 and x86 |

A new branch push cancels an older build for the same branch. Pull requests cancel older builds for the same PR. Manual and tag runs are independent. Release tags also require a dependency audit and create a draft release after all packages succeed.

The compatibility workflow runs desktop E2E tests every Sunday at 6:07 AM UTC, on `release-tag/*` pushes, and on manual dispatch. The Sunday run also tests Firefox and WebKit on Ubuntu. Release builds already cover both browsers.

The desktop compatibility matrix covers macOS Sequoia 15 and Tahoe 26 on both Apple Silicon and Intel, Windows Server 2022 and 2025, and Windows 11 on ARM64. GitHub-hosted runners do not provide Windows 8.1, Windows 10, or Windows 11 x64 desktop images. Those require separate self-hosted or cloud-VM certification when they are part of the support policy.

## Release confidence

Before a security-focused release, the minimum useful check should be:

1. unit tests
2. Electron integration tests for storage, lock state, password, brute-force, and encryption services
3. desktop E2E lock/encryption happy paths
4. targeted v0.5 security and encryption checks
5. production build
6. npm audit review

The goal is not to test every implementation detail. The goal is to make security issues boringly hard to reintroduce.
