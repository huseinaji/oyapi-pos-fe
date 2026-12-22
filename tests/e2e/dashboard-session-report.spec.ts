import { expect, test } from '@playwright/test';
import { installApiMocks, STORE_ID } from './fixtures';

test('browses session stock reports through server-paginated history', async ({
  page,
}) => {
  const requestedPages: number[] = [];
  await installApiMocks(page, {
    authenticated: true,
    storeRole: 'admin',
    userRole: 'ADMIN',
  });
  await page.route(
    `**/api/v1/store/${STORE_ID}/pos-session*`,
    async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== `/api/v1/store/${STORE_ID}/pos-session`) {
        await route.fallback();
        return;
      }

      const currentPage = Number(url.searchParams.get('page') ?? 1);
      const limit = Number(url.searchParams.get('limit') ?? 20);
      requestedPages.push(currentPage);
      const count = 21;
      const start = (currentPage - 1) * limit;
      const rows = Array.from(
        { length: Math.max(0, Math.min(limit, count - start)) },
        (_, index) => {
          const createdAt = new Date(
            Date.now() - (start + index) * 86_400_000,
          ).toISOString();
          return {
            id: `session-${start + index}`,
            storeId: STORE_ID,
            status: 'closed',
            createdAt,
            updatedAt: createdAt,
            createdBy: 'test-user',
            closedAt: createdAt,
            closedBy: 'test-user',
            openingCash: 0,
            actualCash: 0,
            items: [],
          };
        },
      );
      await route.fulfill({ status: 200, json: { count, rows } });
    },
  );

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Dashboard', exact: true }).last(),
  ).toBeVisible();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();

  await page.getByRole('button', { name: 'Next session page' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect.poll(() => requestedPages).toContain(2);
});
