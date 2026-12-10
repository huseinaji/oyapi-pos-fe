import { expect, test } from '@playwright/test';
import { installApiMocks } from './fixtures';

test.describe('Authentication and route guards', () => {
  test('shows required-field validation without sending a login request', async ({
    page,
  }) => {
    const writes = await installApiMocks(page);
    await page.goto('/login');

    await page.getByRole('button', { name: 'Masuk' }).click();

    await expect(
      page.getByText('Masukkan email atau nama pengguna Anda'),
    ).toBeVisible();
    await expect(page.getByText('Kata sandi minimal 6 karakter')).toBeVisible();
    expect(writes).toHaveLength(0);
  });

  test('toggles password visibility', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/login');

    const password = page.getByRole('textbox', { name: 'Kata sandi' });
    await password.fill('test-password');
    await expect(password).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Tampilkan kata sandi' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Kata sandi' }),
    ).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: 'Sembunyikan kata sandi' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Kata sandi' }),
    ).toHaveAttribute('type', 'password');
  });

  test('shows a clear message when credentials are rejected', async ({
    page,
  }) => {
    await installApiMocks(page, { loginStatus: 401 });
    await page.goto('/login');

    await page.getByLabel('Email atau nama pengguna').fill('wrong-user');
    await page
      .getByRole('textbox', { name: 'Kata sandi' })
      .fill('wrong-password');
    await page.getByRole('button', { name: 'Masuk' }).click();

    await expect(page.getByText('Email atau kata sandi salah.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('logs in and routes to the authenticated dashboard', async ({
    page,
  }) => {
    await installApiMocks(page);
    await page.goto('/login');

    await page.getByLabel('Email atau nama pengguna').fill('administrator');
    await page
      .getByRole('textbox', { name: 'Kata sandi' })
      .fill('test-password');
    await page.getByRole('button', { name: 'Masuk' }).click();

    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'Dashboard', exact: true }).last(),
    ).toBeVisible();
  });

  test('logs in users without dashboard access to cashier sessions', async ({
    page,
  }) => {
    await installApiMocks(page, { userRole: 'CASHIER' });
    await page.goto('/login');

    await page.getByLabel('Email atau nama pengguna').fill('cashier');
    await page
      .getByRole('textbox', { name: 'Kata sandi' })
      .fill('test-password');
    await page.getByRole('button', { name: 'Masuk' }).click();

    await expect(page).toHaveURL('/cashier-sessions');
    await expect(
      page.getByRole('heading', { name: 'Cashier sessions', exact: true }),
    ).toBeVisible();
  });

  test('redirects users without dashboard access away from the dashboard', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      userRole: 'USER',
    });
    await page.goto('/');

    await expect(page).toHaveURL('/cashier-sessions');
    await expect(
      page.getByRole('heading', { name: 'Cashier sessions', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Dashboard', exact: true }),
    ).toHaveCount(0);
  });

  test('uses the active store role instead of the account role', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      userRole: 'ADMIN',
      storeRole: 'cashier',
    });
    await page.goto('/');

    await expect(page).toHaveURL('/cashier-sessions');
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);

    await page.goto('/users');
    await expect(page).toHaveURL('/cashier-sessions');
  });

  test('grants store admin navigation when the account role is not admin', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      userRole: 'USER',
      storeRole: 'admin',
    });
    await page.goto('/');

    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'Dashboard', exact: true }).last(),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Users' })).toBeVisible();

    await page.goto('/stock-ledger');
    await expect(page).toHaveURL('/stock-ledger');
  });

  test('places account management in the sidebar footer', async ({ page }) => {
    await installApiMocks(page, { authenticated: true });
    await page.goto('/');

    const sidebar = page.locator('[data-sidebar="sidebar"]:visible').first();
    const footer = sidebar.locator('[data-sidebar="footer"]');
    const userMenu = footer.getByRole('button', { name: 'User menu' });

    await expect(userMenu).toBeVisible();
    await expect(sidebar.getByText('test-store · POS')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Profile menu' }),
    ).toHaveCount(0);

    await userMenu.click();
    const accountMenu = page.locator('[data-slot="dropdown-menu-content"]');
    const accountMenuWidth = await accountMenu.evaluate(
      (element) => element.getBoundingClientRect().width,
    );
    expect(accountMenuWidth).toBeGreaterThan(300);
    await expect(
      page.getByRole('menuitem', { name: 'User Settings' }),
    ).toBeVisible();
    await expect(accountMenu).toHaveCSS(
      'border-top-color',
      'rgb(199, 188, 174)',
    );
    await expect(
      accountMenu.locator('[data-slot="dropdown-menu-separator"]').first(),
    ).toHaveCSS('background-color', 'rgb(199, 188, 174)');
    await expect(
      page.getByRole('menuitem', { name: 'Manage Store' }),
    ).toBeVisible();
    const darkModeItem = page.getByRole('menuitemcheckbox', {
      name: 'Dark Mode',
    });
    const wasDark = await page
      .locator('html')
      .evaluate((element) => element.classList.contains('dark'));
    await expect(darkModeItem).toHaveAttribute('aria-checked', String(wasDark));
    await darkModeItem.click();
    await expect
      .poll(() =>
        page
          .locator('html')
          .evaluate((element) => element.classList.contains('dark')),
      )
      .toBe(!wasDark);

    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(userMenu).toBeVisible();
    await userMenu.click();
    await expect(
      page.getByRole('menuitem', { name: 'Manage Store' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Expand sidebar' }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open menu' }).click();
    const mobileSidebar = page.locator(
      '[data-sidebar="sidebar"][data-mobile="true"]',
    );
    await expect(
      mobileSidebar.getByRole('button', { name: 'User menu' }),
    ).toBeVisible();
    await mobileSidebar.getByRole('button', { name: 'User menu' }).click();
    await expect(
      page.getByRole('menuitem', { name: 'Manage Store' }),
    ).toBeVisible();
  });

  test('allows cashier users to open items and item categories', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      userRole: 'CASHIER',
    });
    await page.goto('/products');

    await expect(page).toHaveURL('/products');
    await expect(
      page.getByRole('heading', { name: 'Items', exact: true }).last(),
    ).toBeVisible();

    await page.goto('/item-categories');

    await expect(page).toHaveURL('/item-categories');
    await expect(
      page
        .getByRole('heading', { name: 'Item categories', exact: true })
        .last(),
    ).toBeVisible();
  });

  test('uses the current session without requesting history as a cashier', async ({
    page,
  }) => {
    const historyRequests: URL[] = [];
    const currentSessionRequests: URL[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('/pos-session')) historyRequests.push(url);
      if (url.pathname.endsWith('/current-session'))
        currentSessionRequests.push(url);
    });
    await installApiMocks(page, {
      authenticated: true,
      storeRole: 'cashier',
      posSessionOpen: true,
    });
    await page.goto('/cashier-sessions');
    await expect(
      page.getByRole('heading', { name: 'Cashier sessions', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Sesi Kasir Aktif')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Session Documents' }),
    ).toHaveCount(0);

    expect(currentSessionRequests.length).toBeGreaterThan(0);
    expect(historyRequests).toHaveLength(0);
  });

  test('loads only the requested session pages for store admins', async ({
    page,
  }) => {
    const sessionRequests: URL[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('/pos-session')) sessionRequests.push(url);
    });
    await installApiMocks(page, {
      authenticated: true,
      storeRole: 'admin',
      userRole: 'ADMIN',
    });
    await page.goto('/cashier-sessions');
    await expect(
      page.getByRole('heading', { name: 'Cashier sessions', exact: true }),
    ).toBeVisible();

    expect(sessionRequests).toHaveLength(2);
    expect(
      sessionRequests.map((url) => ({
        page: url.searchParams.get('page'),
        limit: url.searchParams.get('limit'),
        status: url.searchParams.get('status'),
      })),
    ).toEqual(
      expect.arrayContaining([
        { page: '1', limit: '10', status: null },
        { page: '1', limit: '1', status: 'closed' },
      ]),
    );
  });

  test('redirects unauthenticated users from protected pages to login', async ({
    page,
  }) => {
    await installApiMocks(page);
    await page.goto('/products');

    await expect(page).toHaveURL('/login');
    await expect(
      page.getByRole('heading', { name: 'Selamat datang kembali' }),
    ).toBeVisible();
  });

  test('requires store selection before showing store pages', async ({
    page,
  }) => {
    await installApiMocks(page, {
      authenticated: true,
      userHasStore: false,
    });
    await page.goto('/products');

    await expect(page).toHaveURL('/select-store');
    await expect(
      page.getByRole('heading', { name: 'Pilih toko Anda' }),
    ).toBeVisible();
  });

  test('opens the public forgot-password screen', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/forgot-password');

    await expect(page).toHaveURL('/forgot-password');
    await expect(
      page.getByRole('heading', { name: 'Reset kata sandi' }),
    ).toBeVisible();
  });

  test('validates email format before sending signup data', async ({
    page,
  }) => {
    const writes = await installApiMocks(page);
    await page.goto('/auth/signup');

    await page.getByLabel('Username').fill('store-owner');
    await page.getByLabel('Alamat email').fill('not-an-email');
    await page
      .getByRole('textbox', { name: 'Kata sandi' })
      .fill('secure-password');
    await page.getByRole('button', { name: 'Buat akun' }).click();

    await expect(
      page.getByText('Masukkan alamat email yang valid'),
    ).toBeVisible();
    expect(writes).toHaveLength(0);
  });

  test('creates an account and returns to sign in', async ({ page }) => {
    const writes = await installApiMocks(page);
    await page.goto('/auth/signup');

    await page.getByLabel('Username').fill('store-owner');
    await page.getByLabel('Alamat email').fill('owner@example.test');
    await page
      .getByRole('textbox', { name: 'Kata sandi' })
      .fill('secure-password');
    await page.getByRole('button', { name: 'Buat akun' }).click();

    await expect(page).toHaveURL('/login');
    await expect(page.getByText('Akun berhasil dibuat')).toBeVisible();
    expect(writes).toEqual([
      {
        method: 'POST',
        path: '/api/v1/auth/register',
        body: {
          username: 'store-owner',
          email: 'owner@example.test',
          password: 'secure-password',
        },
      },
    ]);
  });

  test('lets a signed-in user without a store create and select their first store', async ({
    page,
  }) => {
    const writes = await installApiMocks(page, {
      authenticated: true,
      userHasStore: false,
      userRole: 'USER',
    });
    await page.goto('/select-store');

    await page.getByRole('button', { name: 'Buat toko pertama Anda' }).click();
    await expect(page).toHaveURL('/create-store');
    await page.getByLabel('Nama toko').fill('Harbor Market');
    await page.getByLabel('Alamat').fill('12 Harbor Road');
    await page.getByLabel('Nomor telepon').fill('+62 812 3456 7890');
    await page
      .getByLabel('URL gambar toko')
      .fill('https://example.test/logo.png');
    await page.getByRole('button', { name: 'Buat toko' }).click();

    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('heading', { name: 'Dashboard', exact: true }).last(),
    ).toBeVisible();
    expect(writes).toContainEqual({
      method: 'POST',
      path: '/api/v1/store',
      body: {
        name: 'Harbor Market',
        address: '12 Harbor Road',
        phone: '+62 812 3456 7890',
        imageUrl: 'https://example.test/logo.png',
      },
    });
  });
});
