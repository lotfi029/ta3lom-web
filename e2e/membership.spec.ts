import { expect, test } from '@playwright/test';

/**
 * CR-01 FE-2 — «عضوية الجمعية», end to end against the stub API, Arabic first.
 * The field picker is a group of native radios, so the keyboard contract is the browser's own:
 * Tab enters the group, the arrow keys move the selection.
 */
test.describe('association membership form (/ar)', () => {
  test('choose a field with the keyboard, submit, and see the confirmation', async ({ page }) => {
    await page.goto('/ar/get-involved/membership', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveText('عضوية الجمعية');
    await expect(page.locator('aside')).toHaveCount(0);

    const group = page.getByRole('radiogroup', { name: /مجال العضوية/ });
    await expect(group.getByRole('radio')).toHaveCount(3);

    await page.fill('#m-name', 'سارة');
    await page.fill('#m-email', 'sara@example.sa');

    // Submitting with no field shows the group's own error, announced through aria-describedby.
    await page.getByRole('button', { name: 'أرسل الطلب' }).click();
    await expect(page.locator('#m-field-error')).toContainText('اختر مجال العضوية');
    await expect(group).toHaveAttribute('aria-invalid', 'true');

    await group.getByRole('radio').first().focus();
    await page.keyboard.press('Space');
    await expect(group.getByRole('radio').nth(0)).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(group.getByRole('radio').nth(1)).toBeChecked();

    await page.fill('#m-notes', 'أرغب في المساهمة.');
    const request = page.waitForRequest((r) => r.url().endsWith('/submissions/membership') && r.method() === 'POST');
    await page.getByRole('button', { name: 'أرسل الطلب' }).click();
    const body = (await request).postDataJSON();
    expect(body.fieldId).toBe('a1000000-0000-4000-8000-000000000002');
    expect(body.notes).toBe('أرغب في المساهمة.');
    expect(body.organisation).toBeUndefined();
    await expect(page.getByRole('heading', { name: 'تم استلام طلبك' })).toBeFocused();
  });

  test('a field unpublished while the form was open: refetch and ask for another', async ({ page }) => {
    await page.goto('/ar/get-involved/membership', { waitUntil: 'networkidle' });
    await page.route('**/submissions/membership', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ statusCode: 400, code: 'VALIDATION_FAILED', message: 'Validation failed', fields: { fieldId: 'must reference a published membership field' } }),
      }),
    );
    await page.fill('#m-name', 'سارة');
    await page.fill('#m-email', 'sara@example.sa');
    await page.getByRole('radio').first().check();
    const refetch = page.waitForRequest((r) => r.url().endsWith('/membership/fields'));
    await page.getByRole('button', { name: 'أرسل الطلب' }).click();
    await refetch;
    await expect(page.locator('#m-field-error')).toContainText('المجال المختار لم يعد متاحًا، اختر مجالًا آخر');
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  });

  test('English labels fall back to Arabic when a field has no English name', async ({ page }) => {
    await page.goto('/en/get-involved/membership', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveText('Association membership');
    await expect(page.getByRole('radio', { name: /التدريب وبناء القدرات/ })).toHaveCount(1);
  });
});
