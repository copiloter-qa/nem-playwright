import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

/**
 * NEM Search widget smoke test (read-only).
 * - Uses the saved authenticated session (playwright/.auth/nem-user.json).
 * - Types a keyword and clears it again; the "Search" button is never clicked,
 *   so no query is executed and no NEM data is created, changed or deleted.
 */
const NEM_URL = process.env.NEM_QA_URL ?? 'https://dtlexqapp19.bentley.com/NEMUI_NEM49QP/';
const STORAGE_STATE =
  process.env.NEM_STORAGE_STATE ?? path.join(__dirname, '..', 'playwright', '.auth', 'nem-user.json');

test.describe('NEM Search widget', () => {
  test.skip(!fs.existsSync(STORAGE_STATE), `No authenticated session at ${STORAGE_STATE}.`);
  test.use({ storageState: STORAGE_STATE });
  // NEM sign-in + app shell rendering takes ~15-25s on QA.
  test.describe.configure({ timeout: 120_000 });

  test('Search widget opens and is usable', async ({ page }) => {
    const main = page.getByRole('main');
    const searchTab = main.getByRole('tab', { name: 'Search', exact: true });

    await test.step('Open NEM QA and wait for the application to load', async () => {
      const response = await page.goto(NEM_URL);
      expect(response?.ok(), `NEM UI returned HTTP ${response?.status()}`).toBeTruthy();

      await expect(page.getByRole('banner').getByText(/^Network Event Manager/)).toBeVisible({ timeout: 60_000 });
      await expect(page).toHaveTitle('Network Event Manager');
      // Widget tabs render after the banner; wait for the Search tab itself.
      await expect(searchTab).toBeVisible({ timeout: 60_000 });
      await expect(searchTab).toBeEnabled();
    });

    // Search widget controls (located by user-facing role / placeholder text).
    const keyword = page.getByPlaceholder('Enter an Event Number or Description');
    const searchButton = page.getByRole('button', { name: 'Search', exact: true });
    // The map toolbar also has a "Clear" button, so scope to the Search widget:
    // the innermost container holding the "Search for" label, the keyword box and the Search button.
    const searchWidget = page
      .locator('div')
      .filter({ has: page.getByText('Search for', { exact: true }) })
      .filter({ has: keyword })
      .filter({ has: searchButton })
      .last();
    const clearButton = searchWidget.getByRole('button', { name: 'Clear', exact: true });

    await test.step('Open the Search widget', async () => {
      await searchTab.click();
    });

    await test.step('Search widget is displayed', async () => {
      await expect(searchWidget.getByText('Search for', { exact: true })).toBeVisible();
      // "Search for" is an editable combobox (<input>), so its selection is the input value.
      await expect(searchWidget.getByRole('combobox')).toHaveValue('Events');
      await expect(page.getByRole('searchbox', { name: 'Enter an Event Number or Description' })).toBeVisible();
      await expect(searchButton).toBeVisible();
      await expect(clearButton).toBeVisible();

      // Initial state: empty keyword, actions disabled.
      await expect(keyword).toBeEditable();
      await expect(keyword).toHaveValue('');
      await expect(searchButton).toBeDisabled();
      await expect(clearButton).toBeDisabled();

      // Map Layers content is no longer shown in this panel.
      await expect(main.getByRole('tab', { name: 'Catalog' })).toBeHidden();
    });

    await test.step('Search widget is usable (enter keyword, then clear — no search executed)', async () => {
      await keyword.fill('smoke-test-probe');
      await expect(keyword).toHaveValue('smoke-test-probe');
      await expect(searchButton).toBeEnabled();
      await expect(clearButton).toBeEnabled();

      await clearButton.click();
      await expect(keyword).toHaveValue('');
      await expect(searchButton).toBeDisabled();
      await expect(clearButton).toBeDisabled();
    });
  });
});
