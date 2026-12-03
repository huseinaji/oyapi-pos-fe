import { expect, test } from '@playwright/test';
import { installApiMocks, STORE_ID, TEST_ITEMS } from './fixtures';

async function openSessionDetails(
  page: Parameters<typeof installApiMocks>[0],
  viewport?: { width: number; height: number },
  itemCount = 1,
  closedSession = false,
) {
  if (viewport) await page.setViewportSize(viewport);
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
  });

  let closed = closedSession;
  const openedAt = new Date(Date.now() - (25 * 60 + 22) * 60_000).toISOString();
  const session = {
    id: 'test-pos-session',
    storeId: STORE_ID,
    store: {
      name: 'Test store',
      imageUrl: null,
      address: null,
      phone: null,
    },
    status: 'active',
    openingCash: 150_000,
    createdAt: openedAt,
    updatedAt: openedAt,
    createdBy: {
      id: 'test-user',
      username: 'administrator',
      role: 'admin',
    },
    closedAt: null as string | null,
    closedBy: null as {
      id: string;
      username?: string;
      name?: string;
      role?: string;
      user?: { username: string };
    } | null,
    items: Array.from({ length: itemCount }, (_, index) => {
      const item =
        index === 0
          ? TEST_ITEMS[0]
          : {
              ...TEST_ITEMS[0],
              id: `test-item-${index + 1}`,
              name: `session item ${index + 1}`,
            };

      return {
        itemId: item.id,
        openingQty: 20 + index,
        soldQty: 3,
        closingQty: 17 + index,
        item,
      };
    }),
  };

  if (closedSession) {
    session.status = 'closed';
    session.closedAt = new Date().toISOString();
    session.closedBy = {
      id: 'test-user',
      name: 'admin',
      role: 'admin',
      user: { username: 'administrator' },
    };
  }

  await page.route(
    `**/api/v1/store/${STORE_ID}/pos-session*`,
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());

      if (request.method() === 'DELETE') {
        closed = true;
        session.status = 'closed';
        session.closedAt = new Date().toISOString();
        session.closedBy = {
          id: 'test-user',
          username: 'administrator',
          role: 'admin',
        };
        await route.fulfill({ status: 200, json: {} });
        return;
      }

      const requestedStatus = url.searchParams.get('status');
      const shouldInclude =
        !requestedStatus ||
        (requestedStatus === 'active' && !closed) ||
        (requestedStatus === 'closed' && closed);
      const rows = shouldInclude ? [session] : [];
      const pageNumber = Number(url.searchParams.get('page') ?? 1);
      const limit = Number(url.searchParams.get('limit') ?? 20);
      await route.fulfill({
        status: 200,
        json: {
          count: rows.length,
          rows: rows.slice((pageNumber - 1) * limit, pageNumber * limit),
        },
      });
    },
  );
  await page.route(
    `**/api/v1/store/${STORE_ID}/pos-session/current-session`,
    async (route) => {
      await route.fulfill({
        status: 200,
        json: closed ? null : session,
      });
    },
  );

  await page.goto('/cashier-sessions');
  await expect(
    page.getByRole('heading', { name: 'Cashier sessions', exact: true }),
  ).toBeVisible();
}

test.describe('Cashier session opening state', () => {
  test('shows an open-session CTA when the current session is not found', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installApiMocks(page, {
      authenticated: true,
      posSessionOpen: false,
    });
    await page.route(
      `**/api/v1/store/${STORE_ID}/pos-session/current-session`,
      (route) =>
        route.fulfill({
          status: 404,
          json: { statusCode: 404, message: 'Current session not found' },
        }),
    );

    await page.goto('/cashier-sessions');
    await expect(
      page.getByRole('heading', {
        name: 'Buka sesi kasir untuk memulai shift',
      }),
    ).toBeVisible();
    await expect(page.getByText('Menunggu Pembukaan')).toBeVisible();
    await page.screenshot({
      path: 'test-results/cashier-session-opening-mobile.png',
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({
      path: 'test-results/cashier-session-opening-desktop.png',
    });

    await page.getByRole('button', { name: 'Open Cashier' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Open cashier' }),
    ).toBeVisible();
    const openingCash = page.getByLabel('Starting cash for the session');
    await expect(openingCash).toHaveValue('150000');
    await expect(
      page.getByRole('button', { name: 'Rp 150.000' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({
      path: 'test-results/cashier-session-opening-modal-desktop.png',
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: 'test-results/cashier-session-opening-modal-mobile.png',
    });
    await page.getByRole('button', { name: 'Rp 300.000' }).click();
    await expect(openingCash).toHaveValue('300000');
    await expect(
      page.getByRole('button', { name: 'Rp 300.000' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('keeps a retry action when loading the current session fails', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      posSessionOpen: false,
    });
    await page.route(
      `**/api/v1/store/${STORE_ID}/pos-session/current-session`,
      (route) =>
        route.fulfill({
          status: 500,
          json: { statusCode: 500, message: 'Server error' },
        }),
    );

    await page.goto('/cashier-sessions');
    const sessionError = page.getByRole('alert');
    await expect(sessionError).toContainText(
      'Sesi kasir belum dapat dimuat. Periksa koneksi, lalu coba lagi.',
      { timeout: 15_000 },
    );
    await expect(
      page.getByRole('button', { name: 'Open Cashier' }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });

  test('tracks opening item stock and never offers bundles', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      posSessionOpen: false,
    });
    await page.route(
      `**/api/v1/store/${STORE_ID}/pos-session/current-session`,
      (route) =>
        route.fulfill({
          status: 404,
          json: { statusCode: 404, message: 'Current session not found' },
        }),
    );
    await page.route(`**/api/v1/store/${STORE_ID}/items*`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/items/categories')) {
        await route.fallback();
        return;
      }

      const items = TEST_ITEMS.map((item) =>
        item.type === 'item_bundle' ? { ...item, isMaintainStock: true } : item,
      );
      await route.fulfill({
        status: 200,
        json: { count: items.length, rows: items },
      });
    });

    await page.goto('/cashier-sessions');
    await page.getByRole('button', { name: 'Open Cashier' }).click();
    await page.getByRole('button', { name: 'Tambah baris item' }).click();
    await page.getByRole('button', { name: 'Select item for row 1' }).click();
    await expect(
      page.getByRole('option', { name: /adonan filling/i }),
    ).toHaveCount(0);
    await page.getByRole('option', { name: /^adonan \(Bin 20 pcs\)$/ }).click();

    await expect(page.getByLabel('Physical count for adonan')).toHaveValue(
      '20',
    );
    await expect(page.getByText('Bin:', { exact: true })).toBeVisible();
    await expect(page.getByText('Reserved:', { exact: true })).toBeVisible();
    await expect(page.getByText('Actual Bin:', { exact: true })).toBeVisible();
    await expect(page.getByText('18 pcs', { exact: true })).toBeVisible();
    await page.screenshot({
      path: 'test-results/cashier-session-opening-items-desktop.png',
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: 'test-results/cashier-session-opening-items-mobile.png',
    });
    await page.getByRole('button', { name: 'Isi cepat' }).click();
    await expect(
      page.getByRole('button', { name: /Select item for row \d+/ }),
    ).toHaveCount(12);
    await expect(
      page.getByRole('button', { name: 'Isi cepat' }),
    ).toBeDisabled();
  });
});

test.describe('Cashier session detail drawer', () => {
  test('searches and filters session documents by supported statuses', async ({
    page,
  }) => {
    await openSessionDetails(page);
    const sessionDocuments = page.locator('[data-slot="section-card"]').filter({
      has: page.getByRole('heading', {
        name: 'Session Documents',
        exact: true,
      }),
    });

    const search = sessionDocuments.getByRole('searchbox', {
      name: 'Cari ID, kasir, catatan',
    });
    await search.fill('test-pos');
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'administrator' })
        .filter({ visible: true }),
    ).toBeVisible();

    await search.fill('no-matching-session');
    await expect(
      sessionDocuments.getByText(
        'Tidak ada sesi yang sesuai dengan pencarian atau filter.',
      ),
    ).toBeVisible();
    await search.fill('');

    await sessionDocuments.getByText('Ditutup', { exact: true }).click();
    await expect(
      sessionDocuments.getByRole('radio', { name: 'Ditutup' }),
    ).toBeChecked();
    await expect(
      sessionDocuments.getByText(
        'Tidak ada sesi yang sesuai dengan pencarian atau filter.',
      ),
    ).toBeVisible();

    await sessionDocuments.getByText('Aktif', { exact: true }).click();
    await expect(
      sessionDocuments.getByRole('radio', { name: 'Aktif' }),
    ).toBeChecked();
    await expect(
      page
        .getByRole('row')
        .filter({ hasText: 'administrator' })
        .filter({ visible: true }),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await sessionDocuments.scrollIntoViewIfNeeded();
    await expect(search).toBeVisible();
    await page.screenshot({
      path: 'test-results/cashier-session-header-mobile.png',
    });
  });

  test('shows active session analytics and opens its details drawer', async ({
    page,
  }) => {
    await openSessionDetails(page);

    await expect(
      page.getByRole('heading', { name: 'Test store', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Sesi Kasir Aktif')).toBeVisible();
    await expect(
      page.getByText('Penjualan Tunai (Cash)', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/Rp\s*4\.000/).first()).toBeVisible();
    await expect(page.getByText(/Rp\s*154\.000/).first()).toBeVisible();

    await page.getByRole('button', { name: 'Rincian' }).click();
    await expect(
      page.getByRole('heading', { name: 'Session test-pos' }),
    ).toBeVisible();
  });

  test('shows operator usernames instead of their roles in session documents', async ({
    page,
  }) => {
    await openSessionDetails(page, undefined, 1, true);
    const sessionTable = page
      .locator('[data-slot="section-card"]')
      .filter({
        has: page.getByRole('heading', {
          name: 'Session Documents',
          exact: true,
        }),
      })
      .locator('table:visible');
    const sessionRow = sessionTable
      .getByRole('row')
      .filter({ hasText: 'administrator' });
    const headers = await sessionTable.locator('thead th').allTextContents();
    const openedByIndex = headers.findIndex(
      (header) => header.trim() === 'Opened by',
    );
    const closedByIndex = headers.findIndex(
      (header) => header.trim() === 'Closed by',
    );

    expect(openedByIndex).toBeGreaterThanOrEqual(0);
    expect(closedByIndex).toBeGreaterThanOrEqual(0);
    await expect(sessionRow.getByRole('cell').nth(openedByIndex)).toHaveText(
      'administrator',
    );
    await expect(sessionRow.getByRole('cell').nth(closedByIndex)).toHaveText(
      'administrator',
    );
    await expect(sessionRow.getByText('admin', { exact: true })).toHaveCount(0);
  });

  test('opens the closing count dialog directly from the active session', async ({
    page,
  }) => {
    await openSessionDetails(page);
    await page.getByRole('button', { name: 'Tutup Kasir' }).click();

    await expect(
      page.getByRole('heading', { name: 'Count closing stock and cash' }),
    ).toBeVisible();
    await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0);
    await expect(page.getByLabel('Real stock count for adonan')).toBeVisible();

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(
      page.getByRole('heading', { name: 'Count closing stock and cash' }),
    ).toHaveCount(0);
    await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0);
  });

  test('records mock stock and cash counts before closing the session', async ({
    page,
  }) => {
    await openSessionDetails(page);
    await page.getByRole('button', { name: 'Tutup Kasir' }).click();

    await expect(
      page.getByRole('heading', { name: 'Count closing stock and cash' }),
    ).toBeVisible();
    await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0);
    await expect(
      page.getByLabel('Real cash counted for the session'),
    ).toBeVisible();
    await page.getByLabel('Real stock count for adonan').first().fill('15');
    await page.getByLabel('Real cash counted for the session').fill('12000');
    await page.getByRole('button', { name: 'Review counts' }).click();
    await expect(
      page.getByRole('heading', { name: 'Review and confirm close' }),
    ).toBeVisible();
    await expect(page.getByText('12.000')).toBeVisible();
    await expect(page.getByText('Cashier closed')).toHaveCount(0);
    await page.getByRole('button', { name: 'Confirm close session' }).click();

    await expect(
      page.getByText(/Physical counts are stored as mock data/),
    ).toBeVisible();
    await page.getByRole('row').filter({ hasText: 'administrator' }).click();
    await expect(
      page.getByText('15 pcs', { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('-2 pcs short', { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(/12\.000/)).toBeVisible();
    await expect(page.getByText('Mock value').first()).toBeVisible();
  });

  test('requires a physical count and cash amount before closing', async ({
    page,
  }) => {
    await openSessionDetails(page);
    await page.getByRole('button', { name: 'Tutup Kasir' }).click();
    await page.getByRole('button', { name: 'Review counts' }).click();
    await expect(
      page.getByText('Enter a valid real stock count for adonan.'),
    ).toBeVisible();

    await page.getByLabel('Real stock count for adonan').first().fill('15');
    await page.getByRole('button', { name: 'Review counts' }).click();
    await expect(
      page.getByText('Enter the actual cash counted before closing.'),
    ).toBeVisible();

    await page.getByLabel('Real cash counted for the session').fill('12000');
    await page.getByRole('button', { name: 'Review counts' }).click();
    await page.getByRole('button', { name: 'Edit counts' }).click();
    await expect(
      page.getByLabel('Real stock count for adonan').first(),
    ).toHaveValue('15');
    await expect(
      page.getByLabel('Real cash counted for the session'),
    ).toHaveValue('12000');
  });

  test('presents the detail drawer from the bottom on mobile', async ({
    page,
  }) => {
    await openSessionDetails(page, { width: 390, height: 844 });
    await page
      .getByRole('row')
      .filter({ hasText: 'administrator' })
      .filter({ visible: true })
      .click();

    await expect(page.locator('[data-slot="drawer-popup"]')).toHaveAttribute(
      'data-swipe-direction',
      'down',
    );
    const itemTable = page.getByRole('table');
    const itemRow = itemTable.getByRole('row').filter({
      has: page.getByRole('cell', { name: 'adonan', exact: true }),
    });
    await expect(
      itemTable.getByRole('columnheader', { name: 'Opening' }),
    ).toBeVisible();
    await expect(
      itemTable.getByRole('columnheader', { name: 'Sold' }),
    ).toBeVisible();
    await expect(
      itemTable.getByRole('columnheader', { name: 'Expected' }),
    ).toBeVisible();
    await expect(itemRow.getByRole('cell').nth(1)).toHaveText('20 pcs');
    await expect(itemRow.getByRole('cell').nth(2)).toHaveText('3 pcs');
    await expect(itemRow.getByRole('cell').nth(3)).toHaveText('17 pcs');
    await itemTable.scrollIntoViewIfNeeded();
    await expect(
      page.getByLabel('Real cash counted for the session'),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Close session' }).click();
    await expect(
      page.getByRole('heading', { name: 'Count closing stock and cash' }),
    ).toBeVisible();
    await expect(
      page.getByLabel('Real cash counted for the session'),
    ).toBeVisible();
  });

  test('keeps the drawer mounted until its closing transition finishes', async ({
    page,
  }) => {
    await openSessionDetails(page);
    await page
      .getByRole('row')
      .filter({ hasText: 'administrator' })
      .filter({ visible: true })
      .click();

    const drawer = page.locator('[data-slot="drawer-popup"]');
    await expect(drawer).toBeVisible();
    await page
      .getByRole('button', { name: 'Close cashier session details' })
      .click();

    await expect(drawer).toHaveAttribute('data-ending-style', '');
    await expect(drawer).toBeHidden();
  });

  test('searches and paginates large session item lists and closing counts', async ({
    page,
  }) => {
    await openSessionDetails(page, undefined, 7);
    await page
      .getByRole('row')
      .filter({ hasText: 'administrator' })
      .filter({ visible: true })
      .click();

    await expect(
      page.getByText('1–5 of 7 matching items').filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByText('session item 6')).toHaveCount(0);
    await page.getByLabel('Search session items').fill('session item 7');
    await expect(
      page.getByText('1–1 of 1 matching item').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('session item 7').filter({ visible: true }),
    ).toBeVisible();
    await page.getByLabel('Search session items').fill('no matching item');
    await expect(
      page.getByText('No session items match “no matching item”.'),
    ).toBeVisible();

    await page.getByLabel('Search session items').fill('');
    await page.getByRole('button', { name: 'Go to next page' }).click();
    await expect(
      page.getByText('6–7 of 7 matching items').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('session item 6').filter({ visible: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Close session' }).click();
    const countDialog = page.getByRole('dialog', {
      name: 'Count closing stock and cash',
    });
    await expect(
      countDialog.getByText('0 of 7 items counted', { exact: true }),
    ).toBeVisible();
    await expect(
      countDialog.getByLabel('Real stock count for adonan'),
    ).toBeVisible();
    await expect(
      countDialog.getByLabel('Real stock count for session item 5'),
    ).toBeVisible();
    await expect(
      countDialog.getByLabel('Real stock count for session item 6'),
    ).toHaveCount(0);

    await countDialog
      .getByLabel('Search items to count')
      .fill('no matching item');
    await expect(
      countDialog.getByText('No session items match “no matching item”.'),
    ).toBeVisible();
    await countDialog
      .getByLabel('Search items to count')
      .fill('session item 7');
    await countDialog
      .getByLabel('Real stock count for session item 7')
      .fill('27');
    await expect(
      countDialog.getByText('1 of 7 items counted', { exact: true }),
    ).toBeVisible();
    await countDialog.getByLabel('Search items to count').fill('');
    await countDialog.getByRole('button', { name: 'Go to next page' }).click();
    await countDialog
      .getByLabel('Real stock count for session item 6')
      .fill('26');
    await countDialog.getByRole('button', { name: 'Review counts' }).click();

    await expect(
      countDialog.getByText('Enter a valid real stock count for adonan.'),
    ).toBeVisible();
    await expect(
      countDialog
        .getByText('1–5 of 7 matching items')
        .filter({ visible: true }),
    ).toBeVisible();
  });

  test('keeps large session item lists usable on mobile', async ({ page }) => {
    await openSessionDetails(page, { width: 390, height: 844 }, 7);
    await page
      .getByRole('row')
      .filter({ hasText: 'administrator' })
      .filter({ visible: true })
      .click();

    await expect(
      page.getByText('1–5 of 7 matching items').filter({ visible: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Go to next page' }).click();
    await expect(
      page.getByText('6–7 of 7 matching items').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('session item 6').filter({ visible: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Close session' }).click();
    const countDialog = page.getByRole('dialog', {
      name: 'Count closing stock and cash',
    });
    await expect(
      countDialog.getByLabel('Real stock count for session item 6'),
    ).toHaveCount(0);
    await countDialog.getByRole('button', { name: 'Go to next page' }).click();
    await expect(
      countDialog.getByLabel('Real stock count for session item 6'),
    ).toBeVisible();
  });
});
