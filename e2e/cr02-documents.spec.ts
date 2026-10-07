import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * CR-02, against the stub API: the About / Governance split, the generic documents pages and the
 * per-section admin screen. The stub is shared by every worker, so the admin test only writes to
 * sections the public tests never read (operational_plan, committee_decisions).
 */
const STUB = 'http://localhost:3000';

async function loginAs(page: Page) {
  await page.goto('/ar/admin/login');
  await page.fill('#l-email', 'admin@ta3lom.sa');
  await page.fill('#l-password', 'password123');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/\/admin\/overview/);
}

async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function token(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${STUB}/auth/login`, { data: { email: 'admin@ta3lom.sa', password: 'password123' } });
  return (await res.json()).accessToken;
}

test.describe('CR-02 public', () => {
  test('header: About has five pages in order; Governance opens with اللوائح والسياسات', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ar/');
    await page.getByRole('button', { name: 'من نحن' }).click();
    await expect(page.locator('#nav-about a')).toHaveText(['الهوية والرسالة', 'الهيكل الإداري', 'التراخيص', 'المستفيدون', 'المواقع المرتبطة']);
    await page.getByRole('button', { name: 'الحوكمة', exact: true }).click();
    const gov = page.locator('#nav-structure a');
    await expect(gov).toHaveCount(9);
    await expect(gov.first()).toHaveText('اللوائح والسياسات');
    await expect(gov.filter({ hasText: 'المستفيدون' })).toHaveCount(0);
    await expect(gov.last()).toHaveText('قرارات المستثمرين');
  });

  test('hero reads تعلّم ذاتيًا.', async ({ page }) => {
    await page.goto('/ar/');
    await expect(page.locator('h1')).toContainText('تعلّم');
    await expect(page.locator('h1 em')).toHaveText('ذاتيًا.');
  });

  test('a new section is prerendered, under Governance, and says it has no documents yet', async ({ page }) => {
    await page.goto('/ar/about/committees');
    await expect(page.locator('h1')).toHaveText('اللجان');
    await expect(page.getByRole('navigation', { name: 'أقسام الحوكمة' }).locator('a')).toHaveCount(9);
    await expect(page.getByRole('navigation', { name: 'أقسام من نحن' })).toHaveCount(0);
    await expect(page.getByText('لا توجد مستندات منشورة في هذا القسم بعد.')).toBeVisible();
    await expect(page.locator('aside')).toHaveCount(0);
  });

  test('managed figures render as typed; reports falls back to the stats total', async ({ page }) => {
    await page.goto('/ar/about/strategic-plan');
    const aside = page.locator('aside');
    await expect(aside.getByRole('heading')).toHaveText('أهداف الخطة');
    await expect(aside.locator('.num')).toHaveText(['5', '81٪']);

    await page.goto('/ar/about/reports');
    await expect(page.locator('aside').getByRole('heading')).toHaveText('ملخص الأثر');
    await expect(page.locator('aside')).toContainText('إجمالي المستفيدين');
  });

  test('About pages show only the About pills', async ({ page }) => {
    await page.goto('/ar/about/identity');
    await expect(page.getByRole('navigation', { name: 'أقسام من نحن' }).locator('a')).toHaveCount(5);
  });
});

test.describe('CR-02 admin documents', () => {
  test('reorder a section and set its figures panel; the public page follows', async ({ page, request }) => {
    const auth = { Authorization: `Bearer ${await token(request)}` };
    for (const titleAr of ['خطة 2026', 'خطة 2025']) {
      await request.post(`${STUB}/admin/documents`, { headers: auth, data: { section: 'operational_plan', titleAr } });
    }

    await loginAs(page);
    await go(page, '/ar/admin/documents?section=operational_plan');
    await expect(page.locator('.section-title')).toHaveText('الخطة التشغيلية');
    const rows = page.locator('.reorder-list > li b');
    await expect(rows).toHaveText(['خطة 2026', 'خطة 2025']);

    const patch = page.waitForRequest((r) => r.url().endsWith('/admin/documents/reorder') && r.method() === 'PATCH');
    await page.getByRole('button', { name: 'نقل للأسفل' }).first().click();
    expect((await patch).postDataJSON().section).toBe('operational_plan');
    await expect(rows).toHaveText(['خطة 2025', 'خطة 2026']);

    // The figures panel: on, a title, one figure.
    await page.getByLabel('إظهار لوحة الأرقام').check();
    await page.fill('#panel-title-ar', 'مؤشرات الخطة');
    await page.getByRole('button', { name: '+ إضافة رقم' }).click();
    await page.getByLabel('رقم 1 — القيمة').fill('12');
    await page.getByLabel('رقم 1 — التسمية (عربي)').fill('مبادرة');
    const put = page.waitForRequest((r) => r.url().endsWith('/admin/documents/sections/operational_plan') && r.method() === 'PUT');
    await page.getByRole('button', { name: 'حفظ اللوحة' }).click();
    expect((await put).postDataJSON()).toMatchObject({ showSummary: true, summaryTitleAr: 'مؤشرات الخطة', figures: [{ value: '12', labelAr: 'مبادرة' }] });
    await expect(page.getByRole('status').filter({ hasText: 'حُفظت لوحة الأرقام.' })).toBeVisible();

    // The prerendered page reloads its resources after hydration, so the new panel appears.
    await page.goto('/ar/about/operational-plan');
    await expect(page.locator('aside').getByRole('heading')).toHaveText('مؤشرات الخطة');
    await expect(page.locator('aside .num')).toHaveText(['12']);
  });

  test('a shown panel with no figures is refused and the error lands on the figures editor', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/documents?section=committee_decisions');
    await page.getByLabel('إظهار لوحة الأرقام').check();
    await page.getByRole('button', { name: 'حفظ اللوحة' }).click();
    await expect(page.locator('ta-figures-editor [role="alert"]')).toBeVisible();
  });
});
