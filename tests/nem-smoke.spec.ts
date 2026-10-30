import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

/**
 * NEM smoke tests (read-only — no data is created, changed or deleted).
 *
 * NEM_QA_URL       NEM UI URL (defaults to the NEM49QP QA environment).
 * NEM_STORAGE_STATE Path to a saved, authenticated browser session. Create it with:
 *   npx playwright codegen --save-storage=playwright/.auth/nem-user.json <NEM_QA_URL>
 *   (sign in manually, wait for NEM to load, then close the browser)
 */
const NEM_URL = process.env.NEM_QA_URL ?? 'https://dtlexqapp19.bentley.com/NEMUI_NEM49QP/';
const STORAGE_STATE =
  process.env.NEM_STORAGE_STATE ?? path.join(__dirname, '..', 'playwright', '.auth', 'nem-user.json');

const nemOrigin = new URL(NEM_URL).origin;
const nemPath = new URL(NEM_URL).pathname;
const IMS_AUTHORIZE = /^https:\/\/qa-ims\.bentley\.com\/connect\/authorize\?.*client_id=network-event-manager/;

test.describe('NEM smoke', () => {
  test('NEM QA is reachable and hands off to Bentley IMS sign-in', async ({ page }) => {
    const response = await page.goto(NEM_URL);
    expect(response, 'NEM UI should return a document response').not.toBeNull();
    expect(response!.ok(), `NEM UI returned HTTP ${response!.status()}`).toBeTruthy();

    // Unauthenticated users must be redirected to the NEM client on Bentley IMS.
    // NEM first shows "Loading. Signing in..." and tries silent sign-in (prompt=none)
    // before the full redirect, so allow longer than the default 5s.
    await expect(page).toHaveURL(IMS_AUTHORIZE, { timeout: 60_000 });
    await expect(page).toHaveTitle('Sign in');
    await expect(page.getByRole('img', { name: 'Bentley Systems logo' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible();
  });

  test.describe('authenticated', () => {
    test.skip(
      !fs.existsSync(STORAGE_STATE),
      `No authenticated session at ${STORAGE_STATE}. See instructions at top of file.`,
    );
    test.use({ storageState: STORAGE_STATE });

    test('main NEM application is displayed', async ({ page }) => {
      const response = await page.goto(NEM_URL);
      expect(response!.ok(), `NEM UI returned HTTP ${response!.status()}`).toBeTruthy();

      // NEM shows "Loading. Signing in..." first, then renders the app shell once the
      // session is validated. Wait for the signed-in UI (read-only checks, nothing is clicked).
      const banner = page.getByRole('banner');
      await expect(banner.getByText(/^Network Event Manager/)).toBeVisible({ timeout: 60_000 });
      await expect(page).toHaveTitle('Network Event Manager');

      // Main NEM workspace: Network Event Properties panel and its toolbar.
      const main = page.getByRole('main');
      await expect(main.getByRole('tab', { name: 'Network Event Properties' })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Create New Event' })).toBeVisible();

      // Must still be on NEM, not bounced to IMS sign-in.
      await expect(page).toHaveURL((url) => url.origin === nemOrigin && url.pathname.startsWith(nemPath));
      await expect(page.getByRole('textbox', { name: 'Email address' })).toBeHidden();
    });
  });
});
