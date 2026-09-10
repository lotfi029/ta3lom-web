/**
 * ta3lom-api's CreateCategoryDto.color is validated as a six-digit hex string
 * (`/^#[0-9a-fA-F]{6}$/`), despite its own @ApiPropertyOptional description saying "Must be a
 * value from tokens.css" — confirmed by reading the validator, not the description (that
 * description is misleading and worth a one-line fix upstream). This is the resolved-hex
 * palette a category color picker submits from, so an editor is still choosing from the same
 * on-brand set tokens.css defines, never typing an arbitrary hex.
 */
export interface CategoryColorOption {
  token: string;
  hex: string;
  nameAr: string;
  nameEn: string;
}

export const CATEGORY_COLORS: CategoryColorOption[] = [
  { token: '--brand', hex: '#1a96c1', nameAr: 'أزرق', nameEn: 'Blue' },
  { token: '--brand-700', hex: '#137aa0', nameAr: 'أزرق داكن', nameEn: 'Dark blue' },
  { token: '--brand-900', hex: '#136578', nameAr: 'أزرق مخضر', nameEn: 'Teal' },
  { token: '--gold', hex: '#a58e36', nameAr: 'ذهبي', nameEn: 'Gold' },
  { token: '--gold-700', hex: '#8c7729', nameAr: 'ذهبي داكن', nameEn: 'Dark gold' },
  { token: '--green', hex: '#1e8e5a', nameAr: 'أخضر', nameEn: 'Green' },
  { token: '--danger', hex: '#c8413b', nameAr: 'أحمر', nameEn: 'Red' },
  { token: '--warn', hex: '#b4661a', nameAr: 'برتقالي', nameEn: 'Orange' },
  { token: '--indigo', hex: '#0e3d4c', nameAr: 'كحلي', nameEn: 'Navy' },
];
