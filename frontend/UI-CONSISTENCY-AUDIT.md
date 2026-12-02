# ACADLYX frontend UI consistency audit

Date: 2026-12-02  
Base branch: `production-upgrade-2026-09-20`  
Implementation branch: `complete-frontend-ui-audit-fixes-2026-12-02`

## Source inventory

The App Router source inventory on the production base contained:

- 312 route `page.tsx` files
- 405 TypeScript/TSX files under `src/app` and `src/components`
- 7 application-level CSS files

The audit focused on the global style cascade, shared navigation/page/card primitives, role landing pages, authentication entry points, and repeated module templates. This matters because the earlier global token sheet established values, but many legacy descendants kept their own Tailwind utility declarations and therefore bypassed inherited values.

## Root causes

1. **Inherited tokens did not override local utilities.** A page could inherit the ACADLYX font or text colour while a child element still declared a separate font size, weight, colour, border, or background.
2. **Repeated templates were not actually shared.** Phase 1 and Phase 2 module templates used different sky/indigo accents, custom oversized headings, separate card radii, and different form focus treatments.
3. **Role landing pages had their own chrome.** Parent and faculty landing pages rendered additional top bars, branding, and sign-out controls inside the already persistent application shell. Their loading and error states also differed.
4. **Several modules used separate visual themes.** Institutional Intelligence had a dark/violet composer and separate heading pattern; the account menu used blue active tabs and blue save actions.
5. **Authentication screens bypassed the shared screen surface.** Login, password request, and password reset each had independent background/card/loading treatments.

## Implemented corrections

### Shared styling enforcement

- Added a platform-wide enforcement layer after the existing global stylesheets.
- Normalized the font family and heading hierarchy in authenticated pages, menus, public pages, and authentication pages.
- Normalized legacy text-size and text-weight utilities within workspace page bodies.
- Standardized legacy bordered panels, card radius/shadow, table headers/rows, input dimensions/borders/focus, and interactive primary actions.
- Mapped blue/indigo/sky/violet primary buttons to the institutional green while leaving semantic success, warning, danger, and informational states available to communicate status.
- Standardized shell-menu and body-level modal portal actions, not just controls inside the main page body.
- Changed the intelligence composer to the same light neutral surface and shared controls.
- Kept the public website's lighter canvas and large hero layout, but aligned its heading/body family and button treatment with the ACADLYX type and brand system.

### Source-level page corrections

- Phase 1 and Phase 2 templates now use `DashboardPageHeader`, `DashboardCard`, shared form-control classes, common metrics, and one records-table pattern.
- Student loading and error states now use the shared UI primitives rather than a one-off skeleton and blue retry button.
- Parent and faculty pages now use the shared page header/loading/error primitives and no longer render duplicate shell branding/sign-out controls.
- Parent landing page no longer inserts a second dark hero surface.
- Institutional Intelligence now uses the shared page header, neutral workspace surface, green status/action accents, and shared form controls.
- Institution Admin landing pages now use the shared page header, metric cards, loading/error states and neutral workspace tiles instead of a separate dark hero.
- Admin module pages now use the shared header, button/input patterns, neutral data-transfer notice and green selected tabs; their blue decorative halo has been removed.
- Student calendar and notification pages now use the same institutional green for selected dates, unread state and actions.
- Student Management now uses the shared page header, card component for form sections, and shared form-control/label classes across role workspaces.
- Login, forgot-password, and reset-password pages now use the shared authentication surface class.
- Account-menu tabs, actions, panel header, avatar fallback, and field focus states now use the same institutional palette.

## Regression checks

Added `scripts/test-ui-consistency.mjs` to the frontend `validate:source` chain. It checks the shared stylesheet load order, Phase 1/2 common primitives, role landing page headers/loading/error states, authentication surface, intelligence theme, account-menu legacy blue removal, and presence of shared design tokens.

## Verification status

The source changes are committed on the implementation branch and are intended for the production-upgrade branch through a pull request. Typecheck, production build, existing source tests, and browser smoke checks must pass in CI before merge. Browser-level visual review is still required to confirm computed styles at desktop and mobile breakpoints.
