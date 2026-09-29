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

test.describe('CR-01 FE-3 admin', () => {
  test('licences: the primary is marked, cannot be deleted, and moving it is confirmed first', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/licenses');
    await expect(page.getByRole('button', { name: 'الترخيص الأساسي: ترخيص الجمعية' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'حذف ترخيص الجمعية' })).toBeDisabled();
    // The image licence expires in 40 days (seeded relative to today).
    await expect(page.locator('ta-reorder-list')).toContainText('ينتهي خلال 60 يومًا');
    await page.getByRole('button', { name: 'الترخيص الأساسي: ترخيص وزارة التعليم' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveText('تغيير الترخيص الأساسي؟');
    await expect(dialog).toContainText('MOE-2023-0457');
    // Cancelled, not confirmed: the public specs read the primary's number.
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
    await expect(page.getByRole('button', { name: 'الترخيص الأساسي: ترخيص الجمعية' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('licences: a licence without its document cannot be published', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/licenses');
    await page.getByRole('button', { name: 'تعديل تصريح قيد المراجعة' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('لا يمكن النشر قبل إرفاق الوثيقة.')).toBeVisible();
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
  });

  test('contact details: the licence number is read-only here, the location parses a Maps link', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/contact-channels');
    const licence = page.locator('.licence-card');
    await expect(licence.locator('.licence-number')).toHaveText('1234');
    await expect(licence.getByRole('link', { name: 'تعديل في «التراخيص»' })).toHaveAttribute('href', /\/admin\/licenses$/);
    await expect(page.locator('#loc-lat')).toHaveValue('24.7136');

    await page.fill('#loc-paste', 'https://maps.app.goo.gl/abc123');
    await page.getByRole('button', { name: 'استخرج الإحداثيات' }).click();
    await expect(page.locator('#loc-paste-msg')).toContainText('الروابط المختصرة');

    await page.fill('#loc-paste', 'https://www.google.com/maps/place/X/@21.4858,39.1925,12z/data=!3m1!4b1');
    await page.getByRole('button', { name: 'استخرج الإحداثيات' }).click();
    await expect(page.locator('#loc-lat')).toHaveValue('21.4858');
    await expect(page.locator('#loc-lng')).toHaveValue('39.1925');
    await expect(page.locator('#loc-zoom')).toHaveValue('12');
    // The preview follows (after its pause) — an allow-listed embed, built from the numbers.
    await expect(page.locator('ta-admin-location-card iframe')).toHaveAttribute('src', /openstreetmap\.org\/export\/embed\.html\?bbox=.*marker=21\.4858%2C39\.1925/);
    // Not saved: the public contact spec reads the seeded location.
    await page.getByRole('button', { name: 'تراجع' }).click();
    await expect(page.locator('#loc-lat')).toHaveValue('24.7136');
  });
});

test.describe('CR-01 FE-4 admin', () => {
  test('feedback: consent gates Published, the preview follows the form, drafts are flagged', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/beneficiary-feedback');
    const row = page.locator('ta-reorder-list li').filter({ hasText: 'مسودة بلا موافقة' });
    await expect(row).toContainText('بلا موافقة');
    await page.getByRole('button', { name: '+ رأي' }).click();
    const dialog = page.getByRole('dialog');
    const published = dialog.getByRole('checkbox', { name: 'منشور' });
    await expect(published).toBeDisabled();
    await dialog.getByLabel('الاسم (عربي)').fill('أبو خالد');
    await expect(dialog.locator('ta-feedback-card')).toContainText('أبو خالد');
    await dialog.getByRole('checkbox', { name: 'تم الحصول على موافقة المستفيد على النشر' }).check();
    await expect(published).toBeEnabled();
    await dialog.getByRole('radio', { name: 'فيديو' }).check();
    await expect(published).toBeDisabled();
    await dialog.getByLabel('رابط فيديو يوتيوب').fill('not a link');
    await dialog.getByRole('button', { name: 'إضافة الفيديو' }).click();
    await expect(dialog.locator('#fb-media-error')).toContainText('لم نتعرف على رابط يوتيوب');
    // Not saved: the public specs count the seeded cards.
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
  });
});

test.describe('CR-01 FE-5 admin', () => {
  test('job titles: tree + live chart; "reports to" never offers the title itself or its descendants', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/job-titles');
    await expect(page.locator('.jt-preview ta-org-chart .box')).toHaveCount(9);
    await page.getByRole('button', { name: 'تعديل نائب الرئيس' }).click();
    const dialog = page.getByRole('dialog');
    const options = await dialog.locator('#jt-parent option').allTextContents();
    const names = options.map((o) => o.replace(/—/g, '').trim());
    expect(names).toContain('رئيس مجلس الإدارة');
    for (const hidden of ['نائب الرئيس', 'المدير التنفيذي', 'المحاسب']) expect(names).not.toContain(hidden);
    await expect(dialog.getByText('إخفاؤه يخفي الفرع كاملًا من المخطط')).toBeVisible();
    // The in-dialog preview follows the unsaved change: hiding the vice chair drops its branch.
    await expect(dialog.locator('.draft-preview .box')).toHaveCount(9);
    await dialog.getByRole('checkbox', { name: 'يظهر في المخطط' }).uncheck();
    await expect(dialog.locator('.draft-preview .box')).toHaveCount(2);
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
  });

  test('leaders: the unlinked pill and filter; the form picks a job title, type shown read-only', async ({ page }) => {
    await loginAs(page);
    await go(page, '/ar/admin/leadership');
    await expect(page.locator('.member-row').filter({ hasText: 'أ. نورة الحربي' })).toContainText('لم يُحدد المسمى الوظيفي');
    await page.getByRole('checkbox', { name: /بدون مسمى وظيفي فقط/ }).check();
    await expect(page.locator('.member-row')).toHaveCount(1);
    await page.getByRole('checkbox', { name: /بدون مسمى وظيفي فقط/ }).uncheck();
    await page.getByRole('button', { name: 'تعديل م. عبدالله السالم' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('#member-title-ar')).toHaveCount(0);
    await expect(dialog.locator('#member-job-title optgroup')).not.toHaveCount(0);
    await expect(dialog.locator('#member-job-title-hint')).toContainText('الإدارة التنفيذية');
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
  });
});
