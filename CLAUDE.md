# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Coules Labs company website (couleslabs.com). Static marketing site built with Astro, deployed on Vercel.

## Commands

- `npm run dev` — Start dev server at localhost:4321
- `npm run build` — Production build to `./dist/`
- `npm run preview` — Preview production build locally
- `npm run astro` — Run Astro CLI (e.g., `npm run astro add`)

## Architecture

Astro site whose only npm dependency is Astro. No CSS framework; all styling is vanilla CSS with CSS custom properties. Requires Node `>=22.12.0`.

**Layout:** `src/layouts/Layout.astro` — global HTML shell, meta/OG tags, Google Fonts (Inter), and the theming system (CSS custom properties for light/dark mode, theme init script).

**Theming:** Dark/light mode via `html.dark` class. All colors use `--color-*` CSS custom properties defined in Layout. The init script sits at the end of `<body>` in `Layout.astro`: it applies the `localStorage` `theme` value, else `prefers-color-scheme`, and writes the result back to `localStorage`, so later OS theme changes are not followed. Toggle component: `src/components/ThemeToggle.astro`.

**Pages:** `src/pages/index.astro` (hero, services, about, contact) and `src/pages/privacy.astro` (privacy policy). Each page has its own copy of the header, nav, footer and their scoped CSS, so shared changes must be made in both. Responsive breakpoint at 768px.

**Layout quirks:** below 768px `index.astro` hides all nav text links. `og:url` in `Layout.astro` is hardcoded to the home page for every page.

**Static assets:** `public/images/` contains logo variants (transparent, white, wordmark). Logo source files live outside the repo at `~/Documents/Personal/Business/Coules Labs/Logos/`.

## Compliance guardrails

- The footer `#privacy` text in `index.astro` and the SMS section of `privacy.astro` are Twilio disclosures. Keep them consistent with each other, and bump the `updated` constant in `privacy.astro` when the policy changes.
- The policy states there are no advertising trackers or analytics cookies, and names Vercel, Fastmail, Twilio and Google Fonts. Update the policy before adding a tracker, contact form or provider.
- Do not remove the `business-profile-verification` meta tag in `Layout.astro`; it looks unused but verifies the business profile.

## Deployment

Vercel auto-deploys on push to `main`. Domain: couleslabs.com. DNS managed via Fastmail (nameservers at messagingengine.com). Git remote uses HTTPS (not SSH).

## Git

Commit email for this repo: `jake@couleslabs.com`

## /auto Test Manifest

Consumed by the `/auto` skill. Keep this section in sync with actual project tooling.

- **Unit**: none (static marketing site — no test suite)
- **Integration**: none
- **E2E / UI**: manual-only (visual review via `npm run dev` at localhost:4321, or via Vercel preview deploy on PR)
- **Smoke / Browser**: `npm run build` (required — catches Astro build/type errors; serves as the build gate in lieu of tests)
- **Lint**: none (no linter configured)
- **Base branch**: `main`
- **Merge strategy**: `--squash --delete-branch`
- **Infrastructure start**: `npm run dev` for local review; Vercel auto-deploys previews on PR

Notes for `/auto`:
- Since there are no automated tests, the Pre-Push Test Gate reduces to `npm run build` passing cleanly.
- For content or visual changes, `/auto` should include a "Manual Verification Needed" section in the PR description pointing the reviewer at the Vercel preview URL (or local `npm run dev`) and listing the sections touched (hero, services, about, contact, theming, responsive breakpoint).
- If tests are added later (e.g., Playwright), update this manifest.
