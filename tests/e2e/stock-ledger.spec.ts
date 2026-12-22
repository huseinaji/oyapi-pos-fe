import { expect, test } from '@playwright/test';
import { installApiMocks, TEST_ITEMS } from './fixtures';

test('filters stock movements by item, direction, and reference', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await installApiMocks(page, { authenticated: true });

  let ledgerRequest: URL | null = null;
  await page.route(
    '**/api/v1/store/test-store/stock-ledger**',
    async (route) => {
      ledgerRequest = new URL(route.request().url());
      await route.fulfill({
        status: 200,
        json: { count: 0, rows: [] },
      });
    },
  );
  await page.goto('/stock-ledger');

  await page.getByRole('button', { name: 'Filter' }).click();
  const itemFilter = page.getByRole('combobox', { name: 'Filter by item' });
  await expect(itemFilter).toBeEnabled();
  await itemFilter.click();
  await page.getByRole('option', { name: 'adonan', exact: true }).click();
  await expect
    .poll(() => ledgerRequest?.searchParams.get('itemId'))
    .toBe(TEST_ITEMS[0].id);

  await page
    .getByRole('combobox', { name: 'Filter by movement direction' })
    .click();
  await page.getByRole('option', { name: 'Keluar', exact: true }).click();
  await expect
    .poll(() => ledgerRequest?.searchParams.get('ledgerDirection'))
    .toBe('out');

  await page.getByRole('combobox', { name: 'Filter by reference' }).click();
  await page.getByRole('option', { name: 'Penjualan', exact: true }).click();
  await expect
    .poll(() => ledgerRequest?.searchParams.get('reference'))
    .toBe('sales_invoice');
  await expect(
    page.getByRole('button', { name: 'Filter, 3 active' }),
  ).toBeVisible();
});

test('shows stock ledger quantity signs using movement direction', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await installApiMocks(page, { authenticated: true });
  await page.route('**/api/v1/store/test-store/stock-ledger**', async (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        count: 2,
        rows: [
          {
            id: 'ledger-out',
            reference: 'pos_session',
            referenceId: 'session-123',
            remarks: null,
            storeId: 'test-store',
            itemId: 'item-finished',
            qty: 4,
            ledgerDirection: 'out',
            balanceAfter: 38,
            status: 'active',
            createdAt: '2026-11-23T10:50:00.000Z',
            updatedAt: '2026-11-23T10:50:00.000Z',
            deletedAt: null,
            item: {
              name: 'croffle icecream',
              description: 'Croffle with ice cream',
              uom: 'pcs',
              sellingPrice: 2000,
            },
          },
          {
            id: 'ledger-in',
            reference: 'stock_adjustment',
            referenceId: 'adjustment-123',
            remarks: null,
            storeId: 'test-store',
            itemId: 'item-raw',
            qty: 7,
            ledgerDirection: 'in',
            balanceAfter: 45,
            status: 'active',
            createdAt: '2026-11-23T10:45:00.000Z',
            updatedAt: '2026-11-23T10:45:00.000Z',
            deletedAt: null,
            item: {
              name: 'adonan',
              description: 'Bahan baku',
              uom: 'pcs',
              sellingPrice: 1000,
            },
          },
        ],
      }),
    }),
  );
  await page.goto('/stock-ledger');

  const table = page.locator('table:visible');
  await table.getByText('croffle icecream', { exact: true }).click();
  const outDetails = page.getByRole('dialog', { name: 'croffle icecream' });
  const outQuantity = outDetails.getByText('-4', { exact: true });
  await expect(outQuantity).toBeVisible();
  await expect(outQuantity).toHaveCSS('color', 'rgb(200, 32, 20)');
  await expect(
    outDetails.getByRole('heading', { name: 'Quantity' }),
  ).toBeVisible();
  await expect(
    outDetails.getByRole('heading', { name: 'Movement' }),
  ).toBeVisible();
  await expect(
    outDetails.getByRole('heading', { name: 'Reference' }),
  ).toBeVisible();
  await expect(
    outDetails.getByRole('heading', { name: 'Timeline' }),
  ).toBeVisible();
  await expect(
    outDetails.getByText('Movement type', { exact: true }),
  ).toBeVisible();
  await expect(
    outDetails.getByText('Balance after', { exact: true }),
  ).toBeVisible();
  await expect(outDetails.getByText('38', { exact: true })).toBeVisible();
  await expect(
    outDetails.getByText('pos_session', { exact: true }),
  ).toBeVisible();
  await expect(
    outDetails.getByText('session-123', { exact: true }),
  ).toBeVisible();
  await expect(outDetails.getByText('Entry ID', { exact: true })).toBeVisible();
  await expect(
    outDetails.getByText('ledger-out', { exact: true }),
  ).toBeVisible();
  await expect(
    outDetails.locator('[data-slot="timeline-date"]'),
  ).toHaveAttribute('datetime', '2026-11-23T10:50:00.000Z');

  await outDetails
    .getByRole('button', { name: 'Close movement details' })
    .last()
    .click();
  await expect(outDetails).toBeHidden();

  await table.getByText('adonan', { exact: true }).click();
  const inDetails = page.getByRole('dialog', { name: 'adonan' });
  const inQuantity = inDetails.getByText('+7', { exact: true });
  await expect(inQuantity).toBeVisible();
  await expect(inQuantity).toHaveCSS('color', 'rgb(0, 117, 74)');
});
