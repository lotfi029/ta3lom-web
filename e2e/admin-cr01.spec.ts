import { expect, test, type Page } from '@playwright/test';

/**
 * CR-01 admin screens, end to end against the stub API. The admin is client-rendered; serve-dist
 * mirrors .htaccess's admin rewrite. Navigation after login is client-side so the in-memory
 * access token (never persisted — ADR-006) survives.
 */
async function loginAs(page: Page, email = 'admin@ta3lom.sa', locale = 'ar') {
  await page.goto(`/${locale}/admin/login`);
  await page.fill('#l-email', email);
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

test.describe('CR-01 FE-2 admin', () => {
  test('a membership field in use cannot be deleted: count shown, applicants never listed, unpublish offered', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/membership-fields');
    await page.getByRole('button', { name: 'حذف التقنية التعليمية' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('لا يمكن حذف هذا المجال');
    await expect(dialog.getByRole('alert')).toContainText('مستخدم في 2 طلب عضوية');
    // PDPL: neither applicant's name nor any submission id reaches the page.
    await expect(dialog).not.toContainText('سارة');
    await expect(dialog).not.toContainText('-4000-');
    // Offered, not pressed: the stub is shared by every e2e worker, and the public-form spec counts
    // this field's radio.
    await expect(dialog.getByRole('button', { name: 'ألغِ النشر' })).toBeVisible();
  });

  test('the membership table shows the chosen field and filters by it', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/membership');
    await expect(page.getByRole('table')).toContainText('التقنية التعليمية');
    await page.getByLabel('المجال').selectOption({ label: 'الإعلام والتواصل' });
    await expect(page.getByText('لا توجد طلبات عضوية.')).toBeVisible();
    await expect(page.locator('ta-bilingual-list-editor')).toHaveCount(0);
  });

  test('mail screens are admin-only: an editor neither sees nor reaches them', async ({ page }) => {
    await loginAs(page, 'editor@ta3lom.sa');
    await expect(page.getByRole('link', { name: 'إعدادات البريد' })).toHaveCount(0);
    await go(page, '/ar/admin/mail-settings');
    await expect(page).toHaveURL(/\/admin\/overview/);
  });

  test('mail settings: the password is never prefilled; save-then-test reports the SMTP answer', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/mail-settings');
    await expect(page.locator('input[type=password]')).toHaveCount(0);
    // "Add a password" on a fresh stub, "Change" once one is saved — either way the input starts empty.
    await page.getByRole('button', { name: /^(إضافة كلمة مرور|تغيير)$/ }).click();
    await expect(page.locator('#mail-password')).toHaveValue('');
    await page.fill('#mail-password', 'correct-horse');
    const put = page.waitForRequest((r) => r.url().endsWith('/admin/mail-settings') && r.method() === 'PUT');
    await page.getByRole('button', { name: 'احفظ ثم أرسل رسالة تجريبية' }).click();
    expect((await put).postDataJSON().password).toBe('correct-horse');
    await expect(page.getByRole('status').filter({ hasText: 'أُرسلت رسالة تجريبية' })).toBeVisible();
    await expect(page.locator('.saved-chip')).toHaveText('محفوظة');
    await expect(page.locator('body')).not.toContainText('correct-horse');
  });

  test('overview flags failed emails from the last 7 days and links to the log', async ({ page }) => {
    await loginAs(page);
    await expect(page.locator('.mail-failed')).toContainText('1');
    await page.locator('.mail-failed a').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('سجل البريد');
  });
});
