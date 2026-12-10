import { expect, test } from '@playwright/test';
import { installApiMocks } from './fixtures';

test('shows product counts in scrollable category filters', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let fullCatalogRequests = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      request.method() === 'GET' &&
      url.pathname === '/api/v1/store/test-store/items'
    ) {
      fullCatalogRequests += 1;
    }
  });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  const allCategory = page.getByRole('button', { name: 'All (12 products)' });
  const dessertCategory = page.getByRole('button', {
    name: 'Dessert (12 products)',
  });

  await expect(allCategory).toBeVisible();
  await expect(allCategory).toHaveAttribute('aria-pressed', 'true');
  await expect(dessertCategory).toBeVisible();
  await dessertCategory.click();
  await expect(dessertCategory).toHaveAttribute('aria-pressed', 'true');
  await expect(allCategory).toHaveAttribute('aria-pressed', 'false');
  expect(fullCatalogRequests).toBe(0);
});

test('keeps sellable items available when category loading fails', async ({
  page,
}) => {
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.route('**/api/v1/store/test-store/items/categories*', (route) =>
    route.fulfill({
      status: 503,
      json: { message: 'Category service unavailable' },
    }),
  );
  await page.goto('/pos');

  await expect(
    page.getByRole('button', { name: 'Add to cart' }).first(),
  ).toBeVisible();
  await expect(page.getByText('Unable to load sellable items')).toHaveCount(0);
});

test('aligns Add to cart buttons at the bottom of product cards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  const bundleCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'adonan filling' });
  const itemCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'croffle icecream' });
  const bundleButton = bundleCard.getByRole('button', { name: 'Add to cart' });
  const itemButton = itemCard.getByRole('button', { name: 'Add to cart' });

  await expect(bundleButton).toBeVisible();
  await expect(itemButton).toBeVisible();

  const [bundleBox, itemBox] = await Promise.all([
    bundleButton.boundingBox(),
    itemButton.boundingBox(),
  ]);
  expect(bundleBox).not.toBeNull();
  expect(itemBox).not.toBeNull();
  expect(
    Math.abs(bundleBox!.y + bundleBox!.height - itemBox!.y - itemBox!.height),
  ).toBeLessThanOrEqual(1);
});

test('keeps product actions visible on hover and quantity controls working', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  const productCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'adonan filling' })
    .first();
  const addButton = productCard.getByRole('button', { name: 'Add to cart' });
  const cardShadow = await productCard.evaluate(
    (card) => getComputedStyle(card).boxShadow,
  );
  await page.locator('html').evaluate((element) => {
    element.classList.remove('dark');
  });
  const accentStrong = await addButton.evaluate((button) => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--accent-strong)';
    (button.parentElement ?? document.body).append(probe);
    const backgroundColor = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return backgroundColor;
  });
  await expect(addButton).toBeVisible();
  await expect(addButton).toBeEnabled();
  await expect(addButton).toHaveCSS('opacity', '1');
  await expect(productCard).toHaveCSS('opacity', '1');
  await expect(productCard).toHaveCSS('transition-property', 'scale');
  await expect(productCard).toHaveCSS('transition-duration', '0.2s');
  await addButton.hover();
  await expect(addButton).toHaveCSS('background-color', accentStrong);
  await expect(productCard).toHaveCSS('box-shadow', cardShadow);
  await expect(productCard).toHaveCSS('scale', '1.001');

  await addButton.click();
  await expect(productCard.getByText('1 in order')).toBeVisible();

  const increaseButton = productCard.getByRole('button', {
    name: 'Increase adonan filling quantity',
  });
  const decreaseButton = productCard.getByRole('button', {
    name: 'Decrease adonan filling quantity',
  });
  await expect(increaseButton).toBeEnabled();
  await expect(increaseButton).toHaveCSS('opacity', '1');
  await expect(decreaseButton).toBeEnabled();
  await expect(productCard).toHaveCSS('opacity', '1');
  await increaseButton.hover();
  await expect(increaseButton).toHaveCSS('background-color', accentStrong);

  await page.locator('html').evaluate((element) => {
    element.classList.add('dark');
  });
  const darkAccentStrong = await increaseButton.evaluate((button) => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--accent-strong)';
    (button.parentElement ?? document.body).append(probe);
    const backgroundColor = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return backgroundColor;
  });
  await increaseButton.hover();
  await expect(increaseButton).toHaveCSS('background-color', darkAccentStrong);
  await page.locator('html').evaluate((element) => {
    element.classList.remove('dark');
  });

  await increaseButton.click();
  await expect(productCard.getByText('2 in order')).toBeVisible();

  await decreaseButton.click();
  await expect(productCard.getByText('1 in order')).toBeVisible();
  await decreaseButton.click();
  await expect(
    productCard.getByRole('button', { name: 'Add to cart' }),
  ).toBeVisible();
});

test('animates the current order drawer when tapped open and closed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  const collapsedBar = page.getByTestId('cart-drawer-collapsed-bar');
  const compactCurrentOrder = collapsedBar.getByRole('button', {
    name: /Current order/,
  });
  await expect(compactCurrentOrder).toHaveAttribute('aria-expanded', 'false');
  await compactCurrentOrder.click();
  const drawer = page.getByTestId('current-order-drawer');
  const currentOrder = drawer.getByRole('button', { name: /Current order/ });
  const drawerPaymentStep = page.getByText('Payment', { exact: true }).last();
  await expect(drawerPaymentStep).toBeVisible();
  await expect(currentOrder).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('adonan filling', { exact: true })).toBeVisible();
  await currentOrder.click();
  await expect(drawer).toBeHidden();
  await expect(compactCurrentOrder).toHaveAttribute('aria-expanded', 'false');
  await compactCurrentOrder.click();
  await expect(drawerPaymentStep).toBeVisible();
  await drawer.getByRole('button', { name: /Current order/ }).click();
  await expect(drawer).toBeHidden();
});

test('opens and closes the current order drawer with vertical pulls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();

  const collapsedBar = page.getByTestId('cart-drawer-collapsed-bar');
  const cdpSession = await page.context().newCDPSession(page);
  await cdpSession.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 1,
  });
  const swipe = async (
    target: ReturnType<typeof page.locator>,
    direction: 'up' | 'down',
  ) => {
    const box = (await target.boundingBox())!;
    const x = box.x + box.width / 2;
    const startY = box.y + box.height / 2;
    const endY = startY + (direction === 'up' ? -120 : 500);
    await cdpSession.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 1, x, y: startY }],
    });
    for (let step = 1; step <= 8; step += 1) {
      await cdpSession.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ id: 1, x, y: startY + ((endY - startY) * step) / 8 }],
      });
      await page.waitForTimeout(16);
    }
    await cdpSession.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  };

  await swipe(page.getByTestId('cart-drawer-swipe-area'), 'up');
  const drawer = page.getByTestId('current-order-drawer');
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole('button', { name: /Current order/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await swipe(page.locator('[data-slot="drawer-swipe-handle"]'), 'down');
  await expect(drawer).toBeHidden();
  await expect(collapsedBar).toBeVisible();

  await collapsedBar.getByRole('button', { name: /Pending/ }).click();
  await expect(drawer).toBeVisible();
  await expect(
    page.getByRole('searchbox', { name: 'Cari transaksi pending' }),
  ).toBeVisible();
  await cdpSession.detach();
});

test('uses a side cart from sm widths and closes the mobile drawer on resize', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 844 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();

  const cartPanel = page.getByTestId('cart-panel');
  const collapsedBar = page.getByTestId('cart-drawer-collapsed-bar');
  await expect(cartPanel).toBeVisible();
  await expect(collapsedBar).not.toBeVisible();

  await page.setViewportSize({ width: 1022, height: 768 });
  await expect(cartPanel).toBeVisible();
  await expect(collapsedBar).not.toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(collapsedBar).toBeVisible();
  await collapsedBar.getByRole('button', { name: /Current order/ }).click();
  const drawer = page.getByTestId('current-order-drawer');
  await expect(drawer).toBeVisible();

  await page.setViewportSize({ width: 1022, height: 768 });
  await expect(drawer).toBeHidden();
  await expect(cartPanel).toBeVisible();
  await expect(collapsedBar).not.toBeVisible();
});

test('keeps one checkout state when switching between desktop and mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await page
    .getByTestId('cart-panel')
    .getByRole('button', { name: 'Continue to payment' })
    .click();
  const customerInput = page
    .getByTestId('cart-panel')
    .getByPlaceholder('Walk-in customer');
  await customerInput.fill('Resized customer');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Current order/ }).click();
  await expect(
    page
      .getByTestId('current-order-content')
      .getByPlaceholder('Walk-in customer'),
  ).toHaveValue('Resized customer');
});

test('opens and completes pending transactions directly from POS', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });

  let transactionStatus = 'pending';
  let completeRequests = 0;
  const pendingInvoice = {
    id: 'transaction-pending-1',
    invoiceId: 'INV-904',
    storeId: 'test-store',
    posSessionId: 'test-pos-session',
    customer: 'Sinta Pramudita',
    paymentMethod: 'cash',
    totalAmount: 97000,
    status: transactionStatus,
    createdBy: 'test-user',
    updatedBy: 'test-user',
    createdAt: '2026-12-06T09:43:00.000Z',
    updatedAt: '2026-12-06T09:43:00.000Z',
    deletedAt: null,
    salesInvoiceItems: [
      {
        id: 'line-1',
        salesInvoiceId: 'transaction-pending-1',
        itemId: 'item-coffee',
        item: {
          name: 'Kopi Susu Gula Aren',
          description: '',
          uom: 'Cup',
          sellingPrice: 26000,
        },
        qty: 2,
        amount: 52000,
      },
      {
        id: 'line-2',
        salesInvoiceId: 'transaction-pending-1',
        itemId: 'item-chicken',
        item: {
          name: 'Chicken Katsu Mentai',
          description: '',
          uom: 'Pcs',
          sellingPrice: 45000,
        },
        qty: 1,
        amount: 45000,
      },
    ],
    creator: {
      id: 'test-user',
      username: 'administrator',
      email: 'admin@example.test',
      role: 'ADMIN',
      status: 'ACTIVE',
      lastLogin: '2026-12-06T09:43:00.000Z',
    },
  };

  await page.route('**/api/v1/store/test-store/invoice**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      request.method() === 'PATCH' &&
      url.pathname.endsWith('/transaction-pending-1/complete')
    ) {
      completeRequests += 1;
      transactionStatus = 'complete';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({}),
      });
      return;
    }

    if (
      request.method() === 'GET' &&
      url.pathname === '/api/v1/store/test-store/invoice'
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          count: transactionStatus === 'pending' ? 1 : 0,
          rows:
            transactionStatus === 'pending'
              ? [{ ...pendingInvoice, status: transactionStatus }]
              : [],
        }),
      });
      return;
    }

    await route.fallback();
  });

  await page.goto('/pos');
  const pendingTab = page.getByRole('button', { name: 'Pending 1' });
  await expect(pendingTab).toBeVisible();
  await pendingTab.click();

  const mobileContent = page.getByTestId('current-order-content');
  const search = mobileContent.getByRole('searchbox', {
    name: 'Cari transaksi pending',
  });
  await expect(search).toBeVisible();
  await expect(mobileContent.getByText('Sinta Pramudita')).toBeVisible();
  await expect(mobileContent.getByText('Kopi Susu Gula Aren')).toBeVisible();
  await expect(
    mobileContent.getByRole('button', { name: 'Semua', exact: true }),
  ).toHaveCount(0);
  await expect(
    mobileContent.getByRole('button', { name: 'Diproses', exact: true }),
  ).toHaveCount(0);

  await search.fill('Chicken Katsu');
  await expect(mobileContent.getByText('Sinta Pramudita')).toBeVisible();
  await search.fill('not found');
  await expect(
    mobileContent.getByText('Tidak ada transaksi yang cocok.'),
  ).toBeVisible();
  await search.fill('');

  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopPanel = page.getByTestId('cart-panel');
  await expect(
    desktopPanel.getByRole('button', { name: 'Selesai' }),
  ).toBeVisible();
  await desktopPanel.getByRole('button', { name: 'Selesai' }).click();
  await expect.poll(() => completeRequests).toBe(1);
  await expect(
    desktopPanel.getByText('Belum ada transaksi pending.'),
  ).toBeVisible();
  await expect(
    desktopPanel.getByRole('button', { name: 'Pending 0' }),
  ).toBeVisible();
});

test('a later product highlight is not cleared by an earlier timer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.clock.install();
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });
  await page.goto('/pos');

  const firstProduct = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'adonan filling' })
    .first();
  const secondProduct = page
    .locator('[data-slot="card"]')
    .filter({ hasText: 'croffle icecream' })
    .first();
  await firstProduct.getByRole('button', { name: 'Add to cart' }).click();
  await page.clock.fastForward(250);
  await secondProduct.getByRole('button', { name: 'Add to cart' }).click();

  await page.clock.fastForward(160);
  await expect(firstProduct).toHaveAttribute('data-highlighted', 'false');
  await expect(secondProduct).toHaveAttribute('data-highlighted', 'true');
});

test('confirms a placed transaction and offers its receipt for printing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiMocks(page, {
    authenticated: true,
    posSessionOpen: true,
    posProducts: true,
  });

  const createdAt = '2026-11-04T08:00:00.000Z';
  const transaction = {
    id: 'transaction-new',
    invoiceId: 'INV-NEW-1',
    storeId: 'test-store',
    posSessionId: 'test-pos-session',
    customer: 'Walk-in Customer',
    paymentMethod: 'qris',
    totalAmount: 2000,
    status: 'complete',
    createdBy: 'test-user',
    updatedBy: 'test-user',
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    salesInvoiceItems: [],
  };
  let createRequestBody: Record<string, unknown> | null = null;

  await page.route('**/api/v1/store/test-store/transaction', async (route) => {
    createRequestBody = route.request().postDataJSON() as Record<
      string,
      unknown
    >;
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(transaction),
    });
  });
  await page.route(
    '**/api/v1/store/test-store/invoice/transaction-new',
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(transaction),
      });
    },
  );

  await page.goto('/pos');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await page.getByRole('button', { name: /Current order/ }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await page
    .getByTestId('current-order-content')
    .getByRole('button', { name: 'qris Scan to pay' })
    .click();
  await page.getByRole('button', { name: 'Review order' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();

  const successDialog = page.getByRole('dialog', {
    name: 'Transaction successful',
  });
  await expect(successDialog).toBeVisible();
  await expect(
    page.getByRole('dialog', { name: 'Transaction successful' }),
  ).toHaveCount(1);
  await expect(
    successDialog.getByText('INV-NEW-1', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => createRequestBody)
    .toMatchObject({
      customer: 'Walk-in Customer',
      paymentMethod: 'qris',
      items: [{ itemId: expect.any(String), qty: 1 }],
    });

  await successDialog.getByRole('button', { name: 'Print receipt' }).click();
  await expect(page).toHaveURL('/transactions/print/transaction-new');
  await expect(page.getByRole('heading', { name: 'POS Studio' })).toBeVisible();
  await expect(page.getByText('INV-NEW-1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible();
});
