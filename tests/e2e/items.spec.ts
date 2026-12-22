import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  BUNDLE_ITEM_ID,
  installApiMocks,
  TEST_ITEMS,
  type ApiMockOptions,
} from './fixtures';

async function openItemsPage(
  page: Page,
  options: ApiMockOptions = {},
): Promise<void> {
  await installApiMocks(page, { authenticated: true, ...options });
  await page.goto('/products');
  await expect(
    page.getByRole('heading', { name: 'Items', exact: true }).last(),
  ).toBeVisible();
}

async function openEditFromRow(page: Page, itemName: string): Promise<void> {
  await page
    .locator('table:visible tbody tr')
    .filter({ has: page.getByText(itemName, { exact: true }) })
    .click();

  const detailDrawer = page.getByRole('dialog', { name: itemName });
  await expect(detailDrawer).toBeVisible();
  await detailDrawer.getByRole('button', { name: 'Edit item' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit item' })).toBeVisible();
}

test.describe('Items catalog', () => {
  test('keeps filters, table, and pagination inside one card on desktop and mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1536, height: 900 });
    await openItemsPage(page);

    const catalogCard = page.locator('[data-slot="section-card"]').filter({
      hasText: 'Search, filter, and manage your product inventory.',
    });
    await expect(catalogCard).toBeVisible();
    await expect(catalogCard).toHaveCSS('border-radius', '12px');
    await expect(catalogCard.locator('[data-slot="framed-table"]')).toHaveCount(
      0,
    );
    const visibleRange = catalogCard.locator('[aria-live="polite"]:visible');
    const catalogTable = catalogCard.locator('table:visible');
    const cardHeader = catalogCard.locator(':scope > div').first();
    const desktopInset = await cardHeader.evaluate(
      (element) => getComputedStyle(element).paddingLeft,
    );
    await expect(visibleRange).toHaveText('1–10 of 13 items');
    await expect(catalogTable.locator('thead th').first()).toHaveCSS(
      'padding-left',
      desktopInset,
    );
    await expect(
      catalogTable.locator('tbody tr').first().locator('td').first(),
    ).toHaveCSS('padding-left', desktopInset);
    await expect(visibleRange.locator('../..')).toHaveCSS(
      'padding-left',
      desktopInset,
    );
    await expect(
      catalogCard.locator('[data-slot="item-thumbnail"]').first(),
    ).toBeVisible();
    await expect(
      catalogCard.locator('table:visible tbody [data-slot="item-thumbnail"]'),
    ).toHaveCount(10);
    await expect(
      catalogCard.locator('img[src^="data:image/svg+xml"]:visible'),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(catalogCard).toBeVisible();
    await expect(catalogTable).toBeVisible();
    const mobileInset = await cardHeader.evaluate(
      (element) => getComputedStyle(element).paddingLeft,
    );
    await expect(catalogTable.locator('thead th').first()).toHaveCSS(
      'padding-left',
      mobileInset,
    );
    await expect(
      catalogTable.locator('tbody tr').first().locator('td').first(),
    ).toHaveCSS('padding-left', mobileInset);
    await expect(visibleRange.locator('../..')).toHaveCSS(
      'padding-left',
      mobileInset,
    );
    await expect(
      catalogCard.locator('table:visible tbody [data-slot="item-thumbnail"]'),
    ).toHaveCount(10);
    await expect(visibleRange).toHaveText('1–10 of 13 items');
  });

  test('filters items by type and resets pagination when the type changes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openItemsPage(page);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('[aria-live="polite"]:visible')).toHaveText(
      '11–13 of 13 items',
    );
    const typeFilter = page.getByRole('combobox', {
      name: 'Filter by item type',
    });
    await expect(typeFilter).toHaveCSS(
      'background-color',
      'rgb(255, 255, 255)',
    );
    await typeFilter.hover();
    await expect(typeFilter).toHaveCSS(
      'background-color',
      'rgb(255, 255, 255)',
    );
    const searchField = page
      .getByRole('textbox', { name: 'Search items' })
      .locator('xpath=..');
    const searchHeight = await searchField.evaluate(
      (element) => getComputedStyle(element).height,
    );
    await expect(typeFilter).toHaveCSS('height', searchHeight);
    const searchRadius = await searchField.evaluate(
      (element) => getComputedStyle(element).borderRadius,
    );
    await expect(typeFilter).toHaveCSS('border-radius', searchRadius);
    await typeFilter.click();
    const selectContent = page.locator('[data-slot="select-content"]:visible');
    const rootFontSize = await page
      .locator('html')
      .evaluate((element) => getComputedStyle(element).fontSize);
    await expect(selectContent).toHaveCSS('border-radius', rootFontSize);
    const allTypesOption = page.getByRole('option', { name: 'All Types' });
    await expect(allTypesOption).toHaveAttribute('aria-selected', 'true');
    await expect(allTypesOption).toHaveCSS('min-height', searchHeight);
    await expect(typeFilter).toHaveCSS(
      'background-color',
      'rgb(255, 255, 255)',
    );
    await page.getByRole('option', { name: 'Raw Material' }).click();

    await expect(
      page.locator('table:visible').getByText('adonan', { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator('table:visible')
        .getByText('croffle icecream', { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('[aria-live="polite"]:visible')).toHaveText(
      '1–1 of 1 item',
    );
  });

  test('views item bin details and opens the ledger filtered to that item', async ({
    page,
  }) => {
    await openItemsPage(page);
    await page.route(
      '**/api/v1/store/test-store/stock-ledger**',
      async (route) =>
        route.fulfill({
          status: 200,
          json: { count: 0, rows: [] },
        }),
    );

    const itemRow = page
      .locator('table:visible tbody tr')
      .filter({ has: page.getByText('adonan', { exact: true }) });
    await itemRow.click();

    const detailDrawer = page.getByRole('dialog', { name: 'adonan' });
    await expect(detailDrawer).toBeVisible();
    await expect(detailDrawer.locator('figure')).toBeVisible();
    await expect(detailDrawer.getByText('Foto item · adonan')).toBeVisible();
    await expect(detailDrawer.getByText('Informasi stok')).toBeVisible();
    await expect(detailDrawer.getByText('20 Pieces')).toBeVisible();
    await expect(detailDrawer.getByText('Stok reserved')).toBeVisible();
    await expect(detailDrawer.getByText('2 Pieces')).toBeVisible();
    await expect(
      detailDrawer.getByText('Identitas & klasifikasi'),
    ).toBeVisible();
    await expect(detailDrawer.getByText('Visibilitas katalog')).toBeVisible();
    await expect(detailDrawer.getByText('Tampil di katalog')).toBeVisible();
    await expect(detailDrawer.getByText('Harga & aturan')).toBeVisible();
    await expect(
      detailDrawer.getByRole('heading', { name: 'Timeline' }),
    ).toBeVisible();
    await expect(detailDrawer.getByText('Item dibuat')).toBeVisible();
    await expect(detailDrawer.getByText('Dibuat oleh:')).toContainText(
      'test-user',
    );
    await expect(
      detailDrawer.getByText('Terakhir diperbarui').last(),
    ).toBeVisible();
    await expect(detailDrawer.locator('time[datetime]')).toHaveCount(2);
    await expect(detailDrawer.getByText(/Aman|In Stock/i)).toHaveCount(0);

    await detailDrawer.getByRole('button', { name: 'Edit item' }).click();
    const editDrawer = page.getByRole('dialog', { name: 'Edit item' });
    await expect(editDrawer).toBeVisible();
    await editDrawer.getByRole('button', { name: 'Close item form' }).click();
    await expect(editDrawer).toBeHidden();

    await itemRow
      .getByRole('button', { name: 'Actions for adonan', exact: true })
      .click();
    await page.getByRole('menuitem', { name: 'View details' }).click();
    await expect(detailDrawer).toBeVisible();
    await detailDrawer.getByRole('button', { name: 'Kembali' }).click();

    await itemRow.click();
    const reopenedDetailDrawer = page.getByRole('dialog', {
      name: 'adonan',
    });
    const ledgerRequestPromise = page.waitForRequest((request) =>
      new URL(request.url()).pathname.endsWith('/stock-ledger'),
    );
    await reopenedDetailDrawer
      .getByRole('button', { name: 'Kartu stok' })
      .click();

    await expect(page).toHaveURL(
      `/stock-ledger?itemId=${encodeURIComponent(TEST_ITEMS[0].id)}`,
    );
    const request = await ledgerRequestPromise;
    expect(new URL(request.url()).searchParams.get('itemId')).toBe(
      TEST_ITEMS[0].id,
    );
  });

  test('keeps item detail actions visible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openItemsPage(page);
    await page
      .locator('table:visible tbody tr')
      .filter({ has: page.getByText('adonan', { exact: true }) })
      .click();

    const detailDrawer = page.getByRole('dialog', { name: 'adonan' });
    await expect(detailDrawer).toBeVisible();
    await expect(
      detailDrawer.getByRole('button', { name: 'Kartu stok' }),
    ).toBeInViewport();
    await expect(
      detailDrawer.getByRole('button', { name: 'Kembali' }),
    ).toBeInViewport();
    await expect(
      detailDrawer.getByRole('button', { name: 'Edit item' }),
    ).toBeInViewport();
  });

  test('edits an item from the responsive form and can disable it', async ({
    page,
  }) => {
    const writes = await installApiMocks(page, { authenticated: true });
    await page.goto('/products');
    await expect(
      page.getByRole('heading', { name: 'Items', exact: true }).last(),
    ).toBeVisible();
    await openEditFromRow(page, 'croffle icecream');
    await page.setViewportSize({ width: 443, height: 900 });

    const form = page.getByRole('dialog', { name: 'Edit item' });
    await expect(
      form.getByRole('heading', { name: 'Item identity & photo' }),
    ).toBeVisible();
    await expect(
      form.getByRole('heading', { name: 'Type & classification' }),
    ).toBeVisible();
    await expect(
      form.getByRole('heading', { name: 'Harga & ketersediaan' }),
    ).toBeVisible();
    await expect(
      form.getByRole('textbox', { name: 'Initial stock' }),
    ).toBeDisabled();
    await expect(
      form.getByRole('textbox', { name: 'Initial stock' }),
    ).toHaveCSS('cursor', 'not-allowed');
    await expect(form.locator('[data-item-field="disable"]')).toHaveCSS(
      'border-top-width',
      '0px',
    );
    const categorySelect = form.getByRole('button', {
      name: 'Category',
      exact: true,
    });
    const uomSelect = form.getByRole('button', {
      name: 'Unit of measure',
    });
    const categoryAddButton = form.getByRole('button', {
      name: 'Add category',
      exact: true,
    });
    const [categoryBounds, uomBounds, addCategoryBounds] = await Promise.all([
      categorySelect.boundingBox(),
      uomSelect.boundingBox(),
      categoryAddButton.boundingBox(),
    ]);
    if (!categoryBounds || !uomBounds || !addCategoryBounds) {
      throw new Error('Category and unit of measure fields must be visible.');
    }
    expect(categoryBounds.x).toBeLessThan(uomBounds.x);
    expect(Math.abs(categoryBounds.y - uomBounds.y)).toBeLessThan(2);
    expect(Math.abs(categoryBounds.x - addCategoryBounds.x)).toBeLessThan(2);
    expect(addCategoryBounds.y).toBeGreaterThanOrEqual(
      categoryBounds.y + categoryBounds.height,
    );

    await categoryAddButton.click();
    const categoryDialog = page.getByRole('dialog', {
      name: 'New item category',
    });
    await categoryDialog
      .getByRole('textbox', { name: 'Category name' })
      .fill('Smoothies');
    await categoryDialog.getByRole('button', { name: 'Create' }).click();
    await expect(categoryDialog).toBeHidden();
    await expect(categorySelect).toContainText('Smoothies');

    const description = form.getByRole('textbox', { name: 'Description' });
    await expect(description).toHaveValue('croffle icecream description');
    await description.fill('Fresh croffle served with ice cream.');
    await form.getByRole('checkbox', { name: 'Disable item' }).click();
    await form.getByRole('button', { name: 'Save changes' }).click();
    const confirmation = page.getByRole('alertdialog');
    await expect(confirmation).toBeVisible();
    await expect(
      confirmation.getByText(
        'Your updates will be published directly to the item catalog and visible immediately.',
      ),
    ).toBeVisible();
    const confirmationBounds = await confirmation.boundingBox();
    if (!confirmationBounds) {
      throw new Error('Save confirmation must be visible on mobile.');
    }
    expect(confirmationBounds.width).toBeGreaterThan(400);
    expect(confirmationBounds.x).toBeGreaterThanOrEqual(0);
    expect(confirmationBounds.x + confirmationBounds.width).toBeLessThanOrEqual(
      443,
    );
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirmation).toBeHidden();
    await expect(form).toBeVisible();
    expect(writes).toHaveLength(1);

    await form.getByRole('button', { name: 'Save changes' }).click();
    await confirmation.getByRole('button', { name: 'Save changes' }).click();

    await expect(form).toBeHidden();
    expect(writes).toHaveLength(2);
    expect(writes[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/store/test-store/items/categories',
      body: { name: 'Smoothies' },
    });
    expect(writes[1]).toMatchObject({
      method: 'PATCH',
      path: '/api/v1/store/test-store/items/item-finished',
      body: {
        description: 'Fresh croffle served with ice cream.',
        status: 'inactive',
        categoryId: 'category-created-13',
      },
    });
    expect(writes[1].body).not.toHaveProperty('initialStock');
  });

  test('deletes an item from the mobile edit form after confirmation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 443, height: 900 });
    const writes = await installApiMocks(page, { authenticated: true });
    await page.goto('/products');
    await expect(
      page.getByRole('heading', { name: 'Items', exact: true }).last(),
    ).toBeVisible();
    await openEditFromRow(page, 'croffle icecream');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    const deleteButton = form.getByRole('button', { name: 'Delete item' });
    await expect(deleteButton).toBeVisible();
    await expect(deleteButton).toBeInViewport();
    await expect(form.getByRole('button', { name: 'Cancel' })).toBeInViewport();
    await expect(
      form.getByRole('button', { name: 'Save changes' }),
    ).toBeInViewport();
    await deleteButton.click();

    const confirmation = page.getByRole('dialog', { name: 'Delete product' });
    await expect(confirmation).toBeVisible();
    await expect(confirmation.getByText('croffle icecream')).toBeVisible();
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirmation).toBeHidden();
    await expect(form).toBeVisible();
    expect(writes).toHaveLength(0);

    await deleteButton.click();
    await confirmation
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(form).toBeHidden();
    await expect(
      page
        .locator('table:visible')
        .getByText('croffle icecream', { exact: true }),
    ).toHaveCount(0);
    expect(writes).toEqual([
      {
        method: 'DELETE',
        path: '/api/v1/store/test-store/items/item-finished',
        body: {},
      },
    ]);
  });

  test('keeps initial stock visible and disabled for bundle items', async ({
    page,
  }) => {
    await openItemsPage(page);
    await openEditFromRow(page, 'adonan filling');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    const initialStock = form.getByRole('textbox', { name: 'Initial stock' });
    await expect(initialStock).toBeVisible();
    await expect(initialStock).toBeDisabled();
    await expect(initialStock).toHaveCSS('cursor', 'not-allowed');
    await expect(initialStock).toHaveCSS('transition-duration', '0s');
    await expect(initialStock).toHaveValue('Tidak dipakai untuk item bundle');
  });

  test('includes description in the create item request', async ({ page }) => {
    const writes = await installApiMocks(page, { authenticated: true });
    await page.goto('/products');
    await page.getByRole('button', { name: 'Add item' }).first().click();

    const form = page.getByRole('dialog', { name: 'New item' });
    await form
      .locator('label:has(input[type="radio"][value="finished_good"])')
      .click();
    const stockInfo = form.getByRole('button', {
      name: 'Informasi stok awal',
    });
    await stockInfo.click();
    await expect(
      page.getByText('Hanya digunakan saat buat item baru'),
    ).toBeVisible();
    await form.getByRole('textbox', { name: 'Item name' }).fill('Test coffee');
    await form
      .getByRole('textbox', { name: 'Description' })
      .fill('Single-origin coffee beans.');
    const numberInputs = form.locator('input[type="number"]');
    await numberInputs.nth(1).fill('2500');
    const initialStock = numberInputs.nth(2);
    await form.getByRole('button', { name: 'Create item' }).click();
    await expect(
      form.getByText('Enter the initial stock for this finished good.'),
    ).toBeVisible();
    await initialStock.fill('0');
    await form.getByRole('button', { name: 'Create item' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Create item' })
      .click();

    await expect(form).toBeHidden();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/store/test-store/items',
      body: {
        name: 'Test coffee',
        description: 'Single-origin coffee beans.',
        type: 'finished_good',
        initialStock: 0,
      },
    });
  });

  test('uploads product images and refreshes an expired presigned URL', async ({
    page,
  }) => {
    const writes = await installApiMocks(page, { authenticated: true });
    const expiredUrl = 'https://files.test/item-image?signature=expired';
    const refreshedUrl = 'https://files.test/item-image?signature=refreshed';
    let viewUrlRequests = 0;
    let purposeFieldIndex = -1;
    let fileFieldIndex = -1;

    await page.route('**/api/v1/file-storage/upload', async (route) => {
      const body = route.request().postDataBuffer()?.toString() ?? '';
      purposeFieldIndex = body.indexOf('name="purpose"');
      fileFieldIndex = body.indexOf('name="file"');
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'uploaded-image-id' }),
      });
    });
    await page.route(
      '**/api/v1/file-storage/uploaded-image-id/view-url',
      async (route) => {
        viewUrlRequests += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            url: viewUrlRequests === 1 ? expiredUrl : refreshedUrl,
            expiresIn: 3600,
          }),
        });
      },
    );
    await page.route('https://files.test/**', async (route) => {
      if (route.request().url() === expiredUrl) {
        await route.fulfill({ status: 403, body: 'Expired URL' });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r3sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
    });

    await page.goto('/products');
    await page.getByRole('button', { name: 'Add item' }).first().click();
    const form = page.getByRole('dialog', { name: 'New item' });
    await form.getByRole('textbox', { name: 'Item name' }).fill('Image item');
    await form.locator('input[type="file"]').setInputFiles({
      name: 'product.png',
      mimeType: 'image/png',
      buffer: Buffer.from('test image'),
    });

    const preview = form.locator('img[alt="Item preview"]');
    await expect(preview).toHaveAttribute('src', refreshedUrl);
    await expect.poll(() => viewUrlRequests).toBe(2);
    expect(purposeFieldIndex).toBeGreaterThanOrEqual(0);
    expect(fileFieldIndex).toBeGreaterThan(purposeFieldIndex);

    await form.locator('input[type="number"]').nth(1).fill('2000');
    await form.getByRole('button', { name: 'Create item' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Create item' })
      .click();

    await expect(form).toBeHidden();
    expect(writes[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/store/test-store/items',
      body: {
        name: 'Image item',
        imageFileId: 'uploaded-image-id',
      },
    });
    expect(writes[0].body).not.toHaveProperty('imageUrl');
  });

  test('loads the image for a product saved with an image file ID', async ({
    page,
  }) => {
    await installApiMocks(page, { authenticated: true });
    const imageUrl = 'https://files.test/stored-image?signature=current';
    const product = {
      ...TEST_ITEMS[1],
      imageFileId: 'stored-image-id',
      imageUrl: null,
    };
    let viewUrlRequests = 0;

    await page.route('**/api/v1/store/test-store/items*', async (route) => {
      const url = new URL(route.request().url());
      const rows = url.searchParams.has('type') ? [] : [product];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ count: rows.length, rows }),
      });
    });
    await page.route(
      '**/api/v1/file-storage/stored-image-id/view-url',
      async (route) => {
        viewUrlRequests += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ url: imageUrl, expiresIn: 3600 }),
        });
      },
    );
    await page.route('https://files.test/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r3sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
    });

    await page.goto('/products');
    await expect(
      page.getByRole('heading', { name: 'Items', exact: true }).last(),
    ).toBeVisible();
    await page
      .locator('table:visible tbody tr')
      .filter({ has: page.getByText('croffle icecream', { exact: true }) })
      .click();
    const detailDrawer = page.getByRole('dialog', {
      name: 'croffle icecream',
    });
    const detailImage = detailDrawer.locator('img[alt="croffle icecream"]');
    await expect(detailImage).toBeVisible();
    await expect(detailImage).toHaveAttribute('src', imageUrl);
    await expect
      .poll(() =>
        detailImage.evaluate((image) =>
          image instanceof HTMLImageElement ? image.naturalWidth : 0,
        ),
      )
      .toBeGreaterThan(0);
    await expect.poll(() => viewUrlRequests).toBeGreaterThan(0);

    await detailDrawer.getByRole('button', { name: 'Edit item' }).click();
    const form = page.getByRole('dialog', { name: 'Edit item' });
    await expect(form).toBeVisible();
    await expect(form.locator('img[alt="Item preview"]')).toBeVisible();
  });

  test('shows initial stock disabled for bundle items when creating', async ({
    page,
  }) => {
    await openItemsPage(page);
    await page.getByRole('button', { name: 'Add item' }).first().click();
    const form = page.getByRole('dialog', { name: 'New item' });
    await form
      .locator('label:has(input[type="radio"][value="item_bundle"])')
      .click();

    const initialStock = form.getByRole('spinbutton', {
      name: 'Initial stock',
    });
    await expect(initialStock).toBeVisible();
    await expect(initialStock).toBeDisabled();
    await expect(initialStock).toHaveAttribute(
      'placeholder',
      'Tidak dipakai untuk item bundle',
    );
    await expect(
      form.getByText('Stok awal tidak digunakan untuk item bundle.'),
    ).toBeVisible();
  });

  test('explains why bundle components cannot be added when none remain', async ({
    page,
  }) => {
    await openItemsPage(page);
    await page.getByRole('button', { name: 'Add item' }).first().click();

    const form = page.getByRole('dialog', { name: 'New item' });
    await form
      .locator('label:has(input[type="radio"][value="item_bundle"])')
      .click();

    const componentsPanel = form.locator(
      '[aria-labelledby="bundle-components-heading"]',
    );
    const addComponentButton = componentsPanel.getByRole('button', {
      name: 'Add component',
    });
    await expect(addComponentButton).toBeEnabled();
    await addComponentButton.click();

    const componentRows = componentsPanel.locator(
      '[data-slot="bundle-component-row"]',
    );
    await expect(componentRows).toHaveCount(1);
    await componentRows.first().getByRole('button').first().click();
    await page.getByRole('option', { name: 'adonan · Raw Material' }).click();

    await expect(addComponentButton).toBeEnabled();
    await addComponentButton.click();
    await expect(componentRows).toHaveCount(1);
    await expect(page.getByText('Component not added')).toBeVisible();
    await expect(
      page.getByText(
        'All available raw material items are already in this bundle. Remove one to add another.',
      ),
    ).toBeVisible();
  });

  test('shows currency prefixes and right-aligns item prices', async ({
    page,
  }) => {
    await openItemsPage(page);
    await page.getByRole('button', { name: 'Add item' }).first().click();

    const form = page.getByRole('dialog', { name: 'New item' });
    const basePrice = form.getByRole('spinbutton', { name: 'Base price' });
    const sellingPrice = form.getByRole('spinbutton', {
      name: 'Selling price',
    });

    await expect(basePrice).toHaveValue('0');
    await expect(sellingPrice).toHaveValue('0');

    for (const priceInput of [basePrice, sellingPrice]) {
      const wrapper = priceInput.locator('..');
      await expect(wrapper.getByText('Rp', { exact: true })).toBeVisible();
      expect(
        await priceInput.evaluate((input) => getComputedStyle(input).textAlign),
      ).toBe('right');
      expect(
        await wrapper
          .locator('span')
          .evaluate((prefix) => getComputedStyle(prefix).borderRightWidth),
      ).toBe('1px');
    }
  });

  test('renders item category names from the API response', async ({
    page,
  }) => {
    await openItemsPage(page);
    await expect(page.getByText('Bahan baku').first()).toBeVisible();
    await expect(page.getByText('Dessert').first()).toBeVisible();
    await expect(
      page
        .locator('table:visible')
        .getByText('adonan filling', { exact: true }),
    ).toBeVisible();
  });

  test('filters items by search and shows an empty state for no match', async ({
    page,
  }) => {
    await openItemsPage(page);
    const search = page.getByRole('textbox', { name: 'Search items' });
    await search.fill('adonan filling');

    await expect(
      page
        .locator('table:visible')
        .getByText('adonan filling', { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator('table:visible')
        .getByText('croffle icecream', { exact: true }),
    ).toHaveCount(0);

    await search.fill('not-in-the-catalog');
    await expect(page.getByText('No items matched your search.')).toBeVisible();
  });

  test('filters the list by category', async ({ page }) => {
    await openItemsPage(page);
    await page.getByRole('button', { name: 'Bahan baku' }).click();

    await expect(
      page.locator('table:visible').getByText('adonan', { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator('table:visible')
        .getByText('croffle icecream', { exact: true }),
    ).toHaveCount(0);
  });

  test('paginates the item table without hanging', async ({ page }) => {
    const itemListRequests: URL[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (
        url.pathname === '/api/v1/store/test-store/items' &&
        !url.searchParams.has('type')
      ) {
        itemListRequests.push(url);
      }
    });
    await openItemsPage(page);
    await expect(
      page.locator('table:visible').getByText('Catalog item 07'),
    ).toBeVisible();
    await expect(page.locator('[aria-live="polite"]:visible')).toHaveText(
      '1–10 of 13 items',
    );
    await expect(
      page.locator('table:visible').getByText('Catalog item 10'),
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Next' }).click();

    await expect(
      page.locator('table:visible').getByText('Catalog item 10'),
    ).toBeVisible();
    await expect(page.locator('[aria-live="polite"]:visible')).toHaveText(
      '11–13 of 13 items',
    );
    await expect(
      page.locator('table:visible').getByText('adonan', { exact: true }),
    ).toHaveCount(0);
    expect(
      itemListRequests.some(
        (url) =>
          url.searchParams.get('page') === '2' &&
          url.searchParams.get('limit') === '10',
      ),
    ).toBe(true);
  });

  test('paginates item categories using the selected API page size', async ({
    page,
  }) => {
    const categoryRequests: URL[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('/items/categories')) {
        categoryRequests.push(url);
      }
    });
    await installApiMocks(page, { authenticated: true });
    await page.goto('/item-categories');
    await expect(
      page
        .getByRole('heading', { name: 'Item categories', exact: true })
        .last(),
    ).toBeVisible();
    await expect(page.getByText('Bahan baku', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(
      page.getByText('Test category 09', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('[aria-live="polite"]:visible')).toHaveText(
      '11–12 of 12 categories',
    );
    expect(
      categoryRequests.some(
        (url) =>
          url.searchParams.get('page') === '2' &&
          url.searchParams.get('limit') === '10',
      ),
    ).toBe(true);
  });

  test('opens the bundle edit drawer and shows its components', async ({
    page,
  }) => {
    await openItemsPage(page);
    await openEditFromRow(page, 'adonan filling');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    await expect(form).toBeVisible();
    await expect(
      form.getByRole('heading', { name: 'Komponen bundle' }),
    ).toBeVisible();
    await expect(form.getByText('croffle icecream')).toBeVisible();
    await expect(
      form.getByRole('spinbutton', { name: 'Quantity for component 1' }),
    ).toHaveValue('2');
  });

  test('prepopulates existing bundle components while limiting new options to raw materials', async ({
    page,
  }) => {
    await openItemsPage(page);
    await openEditFromRow(page, 'adonan filling');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    await page.setViewportSize({ width: 422, height: 900 });
    await expect(
      form.getByRole('heading', { name: 'Edit item' }),
    ).toBeVisible();
    const bundleTypeCard = form.locator(
      'label:has(input[type="radio"][value="item_bundle"])',
    );
    const rawMaterialTypeCard = form.locator(
      'label:has(input[type="radio"][value="raw_material"])',
    );
    const bundleBackground = await bundleTypeCard.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    await rawMaterialTypeCard.click();
    await expect(rawMaterialTypeCard.locator('input')).toBeChecked();
    await expect(rawMaterialTypeCard).toHaveCSS(
      'background-color',
      bundleBackground,
    );
    await bundleTypeCard.click();
    await expect(bundleTypeCard.locator('input')).toBeChecked();

    const componentsPanel = form.locator(
      '[aria-labelledby="bundle-components-heading"]',
    );
    await expect(componentsPanel).toBeVisible();
    await expect(
      componentsPanel.getByRole('button', { name: 'Add component' }),
    ).toBeVisible();
    const componentRows = componentsPanel.locator(
      '[data-slot="bundle-component-row"]',
    );
    await expect(componentRows).toHaveCount(1);
    const componentSelect = componentRows.first().getByRole('button').first();
    const componentQuantity = componentRows
      .first()
      .getByRole('spinbutton', { name: 'Quantity for component 1' });
    const [selectBounds, quantityBounds] = await Promise.all([
      componentSelect.boundingBox(),
      componentQuantity.boundingBox(),
    ]);
    if (!selectBounds || !quantityBounds) {
      throw new Error('Bundle component fields must be visible.');
    }
    expect(selectBounds.x).toBeLessThan(quantityBounds.x);
    expect(Math.abs(selectBounds.y - quantityBounds.y)).toBeLessThanOrEqual(4);
    await componentsPanel
      .getByRole('button', { name: 'Add component' })
      .click();
    await expect(componentRows).toHaveCount(2);
    await expect(form.locator('input[name="name"]')).toHaveValue(
      'adonan filling',
    );
    await expect(
      form.getByText('croffle icecream · existing component'),
    ).toBeVisible();
    await expect(form.locator('input[type="number"]').first()).toHaveValue('2');

    await form
      .getByRole('button')
      .filter({ hasText: 'existing component' })
      .click();
    const options = page.getByRole('listbox').getByRole('option');
    await expect(options).toHaveText(['adonan · Raw Material']);
    await expect(
      page.getByRole('option', { name: 'croffle icecream' }),
    ).toHaveCount(0);
  });

  test('sends existing bundle components when updating the item', async ({
    page,
  }) => {
    const writes = await installApiMocks(page, { authenticated: true });
    await page.goto('/products');
    await openEditFromRow(page, 'adonan filling');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    await form.locator('input[name="name"]').fill('adonan filling updated');
    await form.getByRole('button', { name: 'Save changes' }).click();
    const confirmation = page.getByRole('alertdialog');
    await expect(confirmation).toBeVisible();
    const confirmationBounds = await confirmation.boundingBox();
    if (!confirmationBounds) {
      throw new Error('Save confirmation must be visible on desktop.');
    }
    expect(confirmationBounds.width).toBeGreaterThan(500);
    expect(confirmationBounds.width).toBeLessThanOrEqual(560);
    await confirmation.getByRole('button', { name: 'Save changes' }).click();

    await expect(form).toBeHidden();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      method: 'PATCH',
      path: `/api/v1/store/test-store/items/${BUNDLE_ITEM_ID}`,
      body: {
        name: 'adonan filling updated',
        itemComponents: [
          {
            componentItemId: 'item-finished',
            qty: 2,
          },
        ],
      },
    });
  });

  test('shows a save error and keeps the edit dialog open when the API rejects an update', async ({
    page,
  }) => {
    await openItemsPage(page, { saveStatus: 500 });
    await openEditFromRow(page, 'adonan filling');

    const form = page.getByRole('dialog', { name: 'Edit item' });
    await form.locator('input[name="name"]').fill('adonan filling updated');
    await form.getByRole('button', { name: 'Save changes' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Save changes' })
      .click();

    await expect(form.getByText('Save rejected by test mock')).toBeVisible();
    await expect(form).toBeVisible();
  });

  test('reports item load failures and allows retry', async ({ page }) => {
    await openItemsPage(page, { failFirstItemsRequest: true });
    await expect(
      page.getByText('Failed to load items. Please try again.'),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(
      page.getByText('Failed to load items. Please try again.'),
    ).toBeHidden();
  });

  test('opens the item detail drawer from a row without navigating away', async ({
    page,
  }) => {
    await openItemsPage(page);
    await page
      .locator('table:visible')
      .getByText('adonan filling', { exact: true })
      .click();
    await expect(page).toHaveURL('/products');
    await expect(
      page.getByRole('dialog', { name: 'adonan filling' }),
    ).toBeVisible();
  });
});
