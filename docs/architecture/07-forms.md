# 07 — Forms

**Revision R1.** Angular Signal Forms (`@angular/forms/signals`). Four public forms and sixteen
admin forms, all following one pattern.

---

## The pattern

```ts
export class VolunteerPage {
  private api = inject(SubmissionsApi);

  model = signal({ name: '', phone: '', email: '', city: '', area: '', hours: null as number | null });

  form = form(this.model, (f) => {
    required(f.name,  { message: $localize`:@@req.name:الاسم مطلوب` });
    required(f.phone, { message: $localize`:@@req.phone:رقم الجوال مطلوب` });
    pattern(f.phone, /^0\d{2}\s?\d{3}\s?\d{4}$/, { message: $localize`:@@fmt.phone:الصيغة 05X XXX XXXX` });
    email(f.email);
  });

  pending = signal(false);
  serverErrors = signal<Record<string, string>>({});

  async submit() {
    if (this.form().invalid()) { this.focusFirstError(); return; }
    this.pending.set(true);
    this.serverErrors.set({});
    try {
      await this.api.volunteer({ ...this.model(), elapsedMs: Date.now() - this.openedAt, website: '' });
      this.toast.success($localize`:@@form.sent:تم استلام طلبك`);
      this.model.set(EMPTY);
    } catch (e) {
      this.handle(e as ApiError);
    } finally {
      this.pending.set(false);
    }
  }
}
```

Three signals per form: the model, the pending flag, and the server errors. Everything else is
derived.

---

## Client validation is a courtesy; the server is the authority

Every rule in the form exists to give fast feedback. Every rule is also enforced by the API,
because the form can be bypassed. Where the two must agree — the phone pattern, the slug pattern,
maximum lengths — they are written once as constants in `core/validation.ts` and mirrored from
the API's DTO constraints, with a comment naming the DTO.

Never validate in the client something the server does not check. It produces a form that
refuses input the API would accept, and nobody can work out why.

---

## Server field errors bind straight onto controls

This is the reason the API's error envelope has a `fields` object.

```ts
private handle(err: ApiError) {
  switch (err.kind) {
    case 'validation':
    case 'rule':
      this.serverErrors.set(err.fields ?? {});
      this.toast.error(messageFor(err.code));
      this.focusFirstError();
      break;
    case 'throttled':
      this.toast.error($localize`:@@form.throttled:حاولت كثيراً. أعد المحاولة بعد قليل.`);
      break;
    case 'offline':
      this.toast.error($localize`:@@form.offline:تعذّر الاتصال. تحقق من اتصالك بالإنترنت.`);
      break;
    default:
      this.toast.error($localize`:@@form.failed:تعذّر الحفظ.`);
  }
}
```

The API returns nested paths with dots — `figures.0.labelAr` — which is the same path shape a
Signal Form control uses, so the lookup is direct:

```html
<ta-field [label]="'العنوان (عربي)'" for="titleAr"
          [error]="form.titleAr().errors()[0]?.message ?? serverErrors()['titleAr']">
  <ta-text-input [control]="form.titleAr" />
</ta-field>
```

`ta-field` takes an error *string*, not a control, which is what makes this work. Keeping the
field component dumb is what lets a server error and a client error render identically.

**Clear `serverErrors` on the next submit**, not on every keystroke. Clearing on input makes an
error vanish before the editor has read it.

---

## Domain errors name their field

The API's rule errors — `THUMBNAIL_REQUIRED`, `FILE_REQUIRED`, `ALT_TEXT_REQUIRED` — all populate
`fields` as well as `code`. That is deliberate: the toast text comes from the code, and the
highlight comes from the field. An editor who tries to publish a post without a thumbnail sees
the message *and* sees the thumbnail picker outlined in red, without the front end knowing what
`THUMBNAIL_REQUIRED` means.

`ALT_TEXT_REQUIRED` is the exception that needs its own handling: its payload is an `assets`
array rather than a field path, because the offending image might be an attachment rather than
the thumbnail. Render it as a list of the images that need alt text, each linking to the media
library.

---

## Accessibility

Non-negotiable, and the source of most form accessibility failures:

1. **Every input has a `<label for>`.** Not a placeholder, not an `aria-label` on a bare input.
   A placeholder disappears when typing starts, which is exactly when a distracted user needs it.
2. **Errors are associated** with `aria-describedby` and the input carries `aria-invalid`.
3. **Focus moves to the first invalid field** on failed submit, and its error is announced.
4. **The submit button is not disabled while invalid.** A disabled button gives a keyboard user
   nothing to press and no explanation. Let the submit happen and show the errors.
5. **`pending` disables the button and announces "جارٍ الإرسال"** through a live region, so a slow
   connection does not look like nothing happened.
6. **Required is marked in text**, not by colour or an asterisk alone.
7. **Tap targets ≥ 44 px** including checkboxes and radios, which are the ones that get missed.

---

## Public forms

| Form | Endpoint | Fields |
|---|---|---|
| Contact | `POST /submissions/contact` | name, email, phone?, message type, message |
| Volunteer | `POST /submissions/volunteer` | name, phone, email?, city?, area, weekly hours? |
| Association membership (CR-01; was "Media membership") | `POST /submissions/membership` | name, organisation?, role?, email, phone?, fieldId (always sent), notes? (≤ 1000) |
| Donation | `POST /donations/intent` | type, amount — **Phase 6, blocked** |

All three submission forms carry two anti-abuse fields the visitor never sees:

```html
<input type="text" name="website" tabindex="-1" autocomplete="off"
       aria-hidden="true" class="hp" [(ngModel)]="model.website">
```

`website` is the honeypot — `.hp` is off-screen, not `display:none`, because some bots skip
hidden inputs. `elapsedMs` is the time between the form rendering and submitting; under two
seconds the API discards it silently with a `202`.

Neither is mentioned in the UI, and a rejected submission returns the same success message a real
one does. Telling a bot why it failed teaches it how to pass. FR-29.

The success state replaces the form with a confirmation rather than showing a toast over an
identical empty form — the second most common form bug after focus management is a visitor
submitting three times because nothing appeared to happen.

### The donate page today

FR-40 to FR-44 are blocked on the payment provider. Until they ship, the donate page shows the
association's bank transfer details (FR-45) so the page is never a dead end. The amount selector
and impact statements are built; the checkout button explains that online payment is coming and
shows the transfer details instead.

---

## Admin forms

Same pattern, more fields, plus three things the public forms do not have:

**Bilingual pairs side by side.** Arabic and English for the same field sit next to each other,
Arabic first, so a missing translation is visible rather than discovered later (FR-30).

**Immutable fields are disabled with an explanation.** A slug after creation, a category's scope
and slug. Disable and say why — *"لا يمكن تغيير الرابط بعد الإنشاء — سيؤدي ذلك إلى كسر الروابط
المنشورة"* — rather than silently discarding the change on save.

**Publish is a checkbox with consequences.** The publish rules — a post needs a thumbnail, a
document needs a file, images need alt text — are checked client-side before submit so the editor
sees the reason inline, and enforced again by the API.

Draft saves skip the publish rules entirely. An editor must be able to save a half-finished post
without a thumbnail; that is the point of a draft.

### CR-01 patterns

- **Always send the link field.** The membership form always sends `fieldId`, the leader form
  always sends `jobTitleId` (uuid, or `null` only for an already-unlinked leader, with that
  leader's stored type and titles re-sent unchanged). A client that omitted them would fall into
  the API's legacy rules. A 400 on `fields.fieldId` re-fetches the fields and asks for another.
- **Write-only secrets.** The SMTP password is never prefilled or rendered. «محفوظة» and a
  *Change* button reveal an empty `new-password` input, and the value is sent only when typed.
  "Save then test" saves first, because the API tests the **saved** settings.
- **Consent gates publish.** A feedback card's Published checkbox is disabled, with the reason,
  until consent is ticked (and a photo or video card has its media); unticking consent clears it.
  The API enforces the same (`CONSENT_REQUIRED`).
- **Server errors on nested setting values.** `PATCH /admin/settings` reports `fields['value.lat']`
  etc.; the location card strips the `value.` prefix onto its own inputs.
- **Radio groups that open a dialog are buttons.** A native radio fires `click` on arrow keys, so
  "make primary" (licences) is a toggle button with `aria-pressed`, not a radio.
- **IN_USE with a count.** A 409 whose `references` is `{count, submissionIds}` shows "used by N —
  unpublish instead". `delete-flow.ts` stores the count only, never the ids (PDPL).

---

## Unsaved changes

The inline editor warns before navigating away with unsaved changes, through a `canDeactivate`
guard comparing the model signal against the loaded row. It does not auto-save: an editor who
half-writes a paragraph and navigates away should not find it published, and a draft-autosave
system is a bigger feature than it looks.

---

## Related

- `../../../ta3lom-api/docs/architecture/03-dto-contracts.md` — the constraints mirrored here
- `../../../ta3lom-api/docs/architecture/06-errors-and-validation.md` — the `fields` map
- [04 — Component inventory](04-component-inventory.md) — `ta-field` and the input primitives
- [05 — Admin shell](05-admin-shell.md)
