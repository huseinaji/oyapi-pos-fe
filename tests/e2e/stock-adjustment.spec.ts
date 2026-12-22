import { expect, test } from '@playwright/test';
import { installApiMocks, TEST_ITEMS } from './fixtures';

test('searches stock adjustments through the API query parameter', async ({
  page,
}) => {
  await installApiMocks(page, { authenticated: true });

  let searchQuery: string | null = null;
  await page.route(
    '**/api/v1/store/test-store/stock-adjustment**',
    async (route) => {
      const requestUrl = new URL(route.request().url());
      searchQuery = requestUrl.searchParams.get('q');

      const rows =
        searchQuery === 'gula pasir'
          ? [
              {
                id: 'adjustment-search',
                storeId: 'test-store',
                type: 'receive',
                remarks: 'Stock opname',
                createdAt: '2026-11-23T10:45:00.000Z',
                updatedAt: '2026-11-23T10:50:00.000Z',
                items: [
                  {
                    id: 'adjustment-search-item',
                    itemId: 'item-sugar',
                    qty: 5,
                    items: {
                      name: 'gula pasir',
                      description: 'Gula',
                      uom: 'kg',
                    },
                  },
                ],
              },
            ]
          : [];

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ count: rows.length, rows }),
      });
    },
  );

  await page.goto('/stock-adjustment');
  await page
    .getByRole('searchbox', { name: 'Cari stock adjustment' })
    .fill('gula pasir');

  await expect.poll(() => searchQuery).toBe('gula pasir');
  await expect(
    page.locator('table:visible').getByText('adjustment-search', {
      exact: true,
    }),
  ).toBeVisible();
});

test('shows stock adjustment details in sections and timeline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, { authenticated: true });
  const remarks =
    'Hasil stock opname dilakukan bersama tim toko. Barang ditemukan rusak pada beberapa kemasan.\nJumlah akhir perlu dikoreksi.';
  await page.route(
    '**/api/v1/store/test-store/stock-adjustment',
    async (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          count: 1,
          rows: [
            {
              id: 'adjustment-123',
              storeId: 'test-store',
              type: 'receive',
              remarks,
              createdAt: '2026-11-23T10:45:00.000Z',
              updatedAt: '2026-11-23T10:50:00.000Z',
              items: [
                {
                  id: 'adjustment-item-1',
                  itemId: 'item-raw',
                  qty: 3,
                  items: {
                    name: 'adonan',
                    description: 'Bahan baku',
                    uom: 'pcs',
                  },
                },
                {
                  id: 'adjustment-item-2',
                  itemId: 'item-sugar',
                  qty: 5,
                  items: {
                    name: 'gula',
                    description: 'Gula pasir',
                    uom: 'kg',
                  },
                },
              ],
            },
          ],
        }),
      }),
  );

  await page.goto('/stock-adjustment');
  await page
    .locator('table:visible')
    .getByText('adjustment-123', { exact: true })
    .click();

  const details = page.getByRole('dialog', { name: 'adjustment-123' });
  await expect(details.getByRole('heading', { name: 'Barang' })).toBeVisible();
  const itemTable = details.getByRole('table');
  await expect(itemTable.locator('tbody tr')).toHaveCount(2);
  await expect(details.getByText('2 barang', { exact: true })).toBeVisible();
  await expect(details.getByText('Nama barang', { exact: true })).toBeVisible();
  await expect(details.getByText('adonan', { exact: true })).toBeVisible();
  await expect(details.getByText('+3 pcs', { exact: true })).toBeVisible();
  await expect(details.getByText('gula', { exact: true })).toBeVisible();
  await expect(details.getByText('+5 kg', { exact: true })).toBeVisible();
  await expect(
    details.getByRole('heading', { name: 'Informasi adjustment' }),
  ).toBeVisible();
  await expect(details.getByText('Store ID', { exact: true })).toHaveCount(0);
  await expect(details.getByText('Tipe', { exact: true })).toBeVisible();
  await expect(
    details.locator('dd').filter({ hasText: 'Stock masuk' }),
  ).toBeVisible();
  const remarksText = details.getByText(remarks, { exact: true });
  await expect(remarksText).toBeVisible();
  await expect(remarksText).toHaveCSS('white-space', 'pre-wrap');
  await expect(
    details.getByRole('heading', { name: 'Timeline' }),
  ).toBeVisible();
  await expect(
    details.locator('[data-slot="timeline-date"]').nth(0),
  ).toHaveAttribute('datetime', '2026-11-23T10:45:00.000Z');
  await expect(details.getByText('Diperbarui', { exact: true })).toBeVisible();
  await expect(
    details.locator('[data-slot="timeline-date"]').nth(1),
  ).toHaveAttribute('datetime', '2026-11-23T10:50:00.000Z');

  await details
    .getByRole('button', { name: 'Lihat detail item adonan' })
    .click();
  const itemDetails = page.getByRole('dialog', { name: 'adonan' });
  await expect(
    itemDetails.getByRole('heading', { name: 'adonan' }),
  ).toBeVisible();
  await itemDetails.getByRole('button', { name: 'Close item details' }).click();
  await expect(itemDetails).toBeHidden();
  await expect(details).toBeVisible();
});

test('requires confirmation before saving stock adjustments', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, { authenticated: true });

  let createBody: Record<string, unknown> | undefined;
  await page.route(
    '**/api/v1/store/test-store/stock-adjustment',
    async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ count: 0, rows: [] }),
        });
        return;
      }

      createBody = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'adjustment-created',
          storeId: 'test-store',
          type: 'issue',
          createdAt: '2026-11-23T10:50:00.000Z',
          updatedAt: '2026-11-23T10:50:00.000Z',
          items: [],
        }),
      });
    },
  );

  await page.goto('/stock-adjustment');
  await page.getByRole('button', { name: 'Buat adjustment' }).first().click();

  const formDialog = page.getByRole('dialog', {
    name: 'Buat stock adjustment',
  });
  const addItemButton = formDialog.getByRole('button', {
    name: 'Tambah barang',
  });
  await expect(addItemButton).toBeEnabled();
  await addItemButton.click();
  await formDialog.getByRole('combobox', { name: 'Barang 1' }).click();
  await page.getByRole('option', { name: /adonan · Stok 20 pcs/ }).click();

  await addItemButton.click();
  await formDialog.getByRole('combobox', { name: 'Barang 2' }).click();
  await page
    .getByRole('option', { name: /croffle icecream · Stok 20 pcs/ })
    .click();
  await formDialog.getByRole('spinbutton', { name: 'Jumlah adonan' }).fill('3');
  await formDialog
    .getByRole('spinbutton', { name: 'Jumlah croffle icecream' })
    .fill('2');
  await formDialog.getByRole('button', { name: 'Simpan adjustment' }).click();

  const confirmationDialog = page.getByRole('dialog', {
    name: 'Konfirmasi perubahan stok',
  });
  await expect(confirmationDialog).toBeVisible();
  await expect(
    confirmationDialog.getByText('Stok 20 → 17 pcs', { exact: true }),
  ).toBeVisible();
  await expect(
    confirmationDialog.getByText('Stok 20 → 18 pcs', { exact: true }),
  ).toBeVisible();
  expect(createBody).toBeUndefined();

  await confirmationDialog.getByRole('button', { name: 'Kembali' }).click();
  await expect(formDialog).toBeVisible();
  await formDialog.getByRole('button', { name: 'Simpan adjustment' }).click();
  await expect(confirmationDialog).toBeVisible();
  expect(createBody).toBeUndefined();

  await confirmationDialog
    .getByRole('button', { name: 'Konfirmasi & simpan' })
    .click();
  await expect
    .poll(() => createBody)
    .toEqual({
      type: 'issue',
      items: [
        { itemId: TEST_ITEMS[0].id, qty: 3 },
        { itemId: TEST_ITEMS[1].id, qty: 2 },
      ],
    });
  await expect(confirmationDialog).toBeHidden();
});
