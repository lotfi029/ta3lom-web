import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormField, FormRoot, form, maxLength, pattern, readonly, required, submit } from '@angular/forms/signals';
import { AdminLeadershipTypesData, CreateLeadershipTypeDto, LeadershipType } from '../../../core/admin-leadership-types.data';
import { I18nService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo.service';
import { mapSubmissionError } from '../../../core/signal-forms.util';
import { AdminPageHeader } from '../../../shared/ui/admin-page-header/admin-page-header';
import { Button } from '../../../shared/ui/button/button';
import { Dialog } from '../../../shared/ui/dialog/dialog';
import { LeadershipTypeNode, LeadershipTypeTreeNode } from './leadership-type-node/leadership-type-node';

interface TypeFormModel {
  slug: string;
  nameAr: string;
  nameEn: string;
  parentId: string | null;
  published: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface ReferenceRow {
  entity: string;
  id: string;
  titleAr: string;
  relation: string;
}

/**
 * FR-65. The tree is built client-side from the flat `parentId` list (leadership-types.service.ts
 * builds the public tree the same way). Depth (max 3) and cycle prevention are enforced
 * server-side; a violation comes back as a field error on `parentId` via mapSubmissionError,
 * same as every other domain rule in this admin.
 */
@Component({
  selector: 'ta-admin-leadership-types',
  imports: [AdminPageHeader, Button, Dialog, FormField, FormRoot, LeadershipTypeNode],
  templateUrl: './leadership-types.html',
  styleUrl: './leadership-types.css',
})
export class LeadershipTypes {
  private readonly seo = inject(SeoService);
  protected readonly data = inject(AdminLeadershipTypesData);
  protected readonly i18n = inject(I18nService);

  protected readonly title = this.i18n.pick('أنواع القيادة', 'Leadership types');
  /** The editor card names the action, as the prototype's `.edbox h3` does. */
  protected readonly newTitle = this.i18n.pick('نوع جديد', 'New type');
  protected readonly editTitle = this.i18n.pick('تعديل النوع', 'Edit type');
  protected readonly lede = this.i18n.pick(
    'هيكل الجمعية — حتى ثلاثة مستويات. الأنواع تُستخدم لتصنيف أعضاء القيادة.',
    "The association's structure — up to three levels. Types are used to group leadership members.",
  );

  protected readonly editing = signal<LeadershipType | null>(null);
  protected readonly isCreating = signal(false);
  protected readonly createParent = signal<LeadershipType | null>(null);
  protected readonly saving = signal(false);
  protected readonly deleteTarget = signal<LeadershipType | null>(null);
  protected readonly deleteReferences = signal<ReferenceRow[] | null>(null);
  protected readonly deleting = signal(false);

  protected readonly roots = computed<LeadershipTypeTreeNode[]>(() => {
    const items = this.data.list.value()?.items ?? [];
    const byParent = new Map<string | null, LeadershipType[]>();
    for (const item of items) {
      const key = item.parentId;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(item);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.sort - b.sort);
    const build = (type: LeadershipType): LeadershipTypeTreeNode => ({
      type,
      children: (byParent.get(type.id) ?? []).map(build),
    });
    return (byParent.get(null) ?? []).map(build);
  });

  /** Flat, depth-indented options for the "parent" select — excludes the type being edited and
   *  everything beneath it, so the picker itself can't offer an obvious cycle (the server still
   *  re-checks; this is just sparing the editor a guaranteed-failing choice). */
  protected readonly parentOptions = computed<{ type: LeadershipType; depth: number }[]>(() => {
    const excludeId = this.editing()?.id ?? null;
    const excluded = new Set<string>();
    if (excludeId) {
      const collectDescendants = (node: LeadershipTypeTreeNode) => {
        excluded.add(node.type.id);
        node.children.forEach(collectDescendants);
      };
      const findAndCollect = (nodes: LeadershipTypeTreeNode[]) => {
        for (const node of nodes) {
          if (node.type.id === excludeId) collectDescendants(node);
          else findAndCollect(node.children);
        }
      };
      findAndCollect(this.roots());
    }
    const flat: { type: LeadershipType; depth: number }[] = [];
    const walk = (nodes: LeadershipTypeTreeNode[], depth: number) => {
      for (const node of nodes) {
        if (!excluded.has(node.type.id)) flat.push({ type: node.type, depth });
        walk(node.children, depth + 1);
      }
    };
    walk(this.roots(), 0);
    return flat;
  });

  protected readonly model = signal<TypeFormModel>(this.emptyModel());
  protected readonly typeForm = form(this.model, (f) => {
    required(f.slug, { message: this.i18n.pick('الرابط مطلوب.', 'Slug is required.') });
    pattern(f.slug, SLUG_PATTERN, {
      message: this.i18n.pick('حروف إنجليزية صغيرة وأرقام وشرطات فقط.', 'Lowercase letters, digits and hyphens only.'),
    });
    required(f.nameAr, { message: this.i18n.pick('الاسم بالعربية مطلوب.', 'The Arabic name is required.') });
    maxLength(f.nameAr, 120, { message: this.i18n.pick('120 حرفًا كحد أقصى.', 'Maximum 120 characters.') });
    readonly(f.slug, { when: () => this.editing() !== null });
  });

  constructor() {
    this.seo.setAdminTitle(`${this.title} — ${this.i18n.pick('لوحة تحكم تعلم', 'ta3lom admin')}`);
  }

  private emptyModel(): TypeFormModel {
    return { slug: '', nameAr: '', nameEn: '', parentId: null, published: true };
  }

  protected startCreateRoot(): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.createParent.set(null);
    this.model.set(this.emptyModel());
  }

  protected startCreateChild(parent: LeadershipType): void {
    this.isCreating.set(true);
    this.editing.set(null);
    this.createParent.set(parent);
    this.model.set({ ...this.emptyModel(), parentId: parent.id });
  }

  protected startEdit(type: LeadershipType): void {
    this.isCreating.set(true);
    this.editing.set(type);
    this.createParent.set(null);
    this.model.set({ slug: type.slug, nameAr: type.nameAr, nameEn: type.nameEn ?? '', parentId: type.parentId, published: type.published });
  }

  protected cancelEdit(): void {
    this.isCreating.set(false);
    this.editing.set(null);
    this.createParent.set(null);
  }

  protected async onSubmit(): Promise<void> {
    this.saving.set(true);
    const ok = await submit(this.typeForm, {
      action: async () => {
        const value = this.model();
        try {
          const current = this.editing();
          if (current) {
            await this.data.update(current.id, { nameAr: value.nameAr, nameEn: value.nameEn || undefined, parentId: value.parentId, published: value.published });
          } else {
            const dto: CreateLeadershipTypeDto = {
              slug: value.slug,
              nameAr: value.nameAr,
              nameEn: value.nameEn || undefined,
              parentId: value.parentId,
              published: value.published,
            };
            await this.data.create(dto);
          }
          return undefined;
        } catch (error) {
          return mapSubmissionError(
            this.typeForm,
            error,
            this.i18n.pick('محاولات كثيرة. حاول لاحقًا.', 'Too many attempts. Try again later.'),
            this.i18n.pick('تعذّر الحفظ.', 'Could not save.'),
            this.i18n,
          );
        }
      },
    });
    this.saving.set(false);
    if (ok) this.cancelEdit();
  }

  protected async onReorder(ids: string[]): Promise<void> {
    await this.data.reorder(ids);
  }

  /** Roots are one reorder group (leadership-types.service.ts) — same up/down swap-and-emit
   *  logic as shared/ui/reorder-list's move(), computed here since roots live in this screen,
   *  not inside the recursive node component. */
  protected moveRoot(index: number, direction: -1 | 1): string[] {
    const roots = [...this.roots()];
    const target = index + direction;
    if (target < 0 || target >= roots.length) return roots.map((r) => r.type.id);
    [roots[index], roots[target]] = [roots[target], roots[index]];
    return roots.map((r) => r.type.id);
  }

  protected requestDelete(type: LeadershipType): void {
    this.deleteTarget.set(type);
    this.deleteReferences.set(null);
  }

  protected cancelDelete(): void {
    this.deleteTarget.set(null);
    this.deleteReferences.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) return;
    this.deleting.set(true);
    try {
      await this.data.remove(target.id);
      this.deleteTarget.set(null);
      this.deleteReferences.set(null);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.deleteReferences.set((error.error?.references as ReferenceRow[]) ?? []);
      }
    } finally {
      this.deleting.set(false);
    }
  }
}
