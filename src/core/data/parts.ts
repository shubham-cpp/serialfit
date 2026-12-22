import { int, pick, shuffle, type Rng } from '../random.ts';
import type { Family, Part } from '../types.ts';
import { CATEGORIES, FAMILY_LABELS, TAGS, type ComponentTemplate } from './catalog.ts';
import { DRAWINGS, GENERIC_NOTES, KINDS, type SpecKind } from './kinds.ts';

type KindMaker = (
  rng: Rng,
  family: Family,
) => { label: string; specs: Record<string, string>; price?: [number, number] };
const kinds: Record<SpecKind, { make: KindMaker; price: [number, number]; notes: string[] }> =
  KINDS;

const codeOf = new Map(CATEGORIES.map((c) => [c.id, c.code]));
const pad = (n: number) => String(n).padStart(5, '0');

/**
 * Creates parts and appends them to `parts`: ids pt00001, pt00002, ... and part numbers
 * SF-BRK-00001 per category, continuing from whatever `parts` already holds.
 */
export function partMaker(rng: Rng, parts: Part[]) {
  const perCategory = new Map<string, number>();
  for (const part of parts)
    perCategory.set(part.categoryId, (perCategory.get(part.categoryId) ?? 0) + 1);
  const nextIds = (categoryId: string) => {
    const number = (perCategory.get(categoryId) ?? 0) + 1;
    perCategory.set(categoryId, number);
    return {
      id: `pt${pad(parts.length + 1)}`,
      partNumber: `SF-${codeOf.get(categoryId) ?? 'GEN'}-${pad(number)}`,
    };
  };

  /** A new part for a component template. */
  const make = (template: ComponentTemplate, families: Family[]): Part => {
    const [component, categoryId, , kindName, band] = template;
    const kind = kinds[kindName];
    const family = families[0] ?? 'forklift';
    const spec = kind.make(rng, family);
    const [min, max] = band ?? spec.price ?? kind.price;
    const label = families.length > 1 ? 'most machines' : FAMILY_LABELS[family];
    const part: Part = {
      ...nextIds(categoryId),
      name: spec.label === '' ? component : `${component} ${spec.label}`,
      component,
      categoryId,
      description: `${component} for ${label}. ${pick(rng, [...kind.notes, ...GENERIC_NOTES])}`,
      price: int(rng, min, max) / 100,
      currency: 'EUR',
      stock: rng() < 0.12 ? 0 : int(rng, 1, 240),
      specs: spec.specs,
      tags: shuffle(rng, TAGS)
        .slice(0, int(rng, 0, 2))
        .sort(),
      drawing: DRAWINGS[kindName] ?? null,
      replaces: null,
    };
    parts.push(part);
    return part;
  };

  /** The other-hand version of a part: the same in everything but its number. */
  const mirror = (one: Part): Part => {
    const part: Part = {
      ...one,
      ...nextIds(one.categoryId),
      specs: { ...one.specs },
      tags: [...one.tags],
    };
    parts.push(part);
    return part;
  };

  /**
   * A part made to replace `old`: same component, name and specs (form, fit and function), a new
   * part number, a price within 15% of the old one.
   */
  const supersede = (old: Part): Part => {
    const part: Part = {
      ...old,
      ...nextIds(old.categoryId),
      description: `${old.description.split('. ')[0] ?? old.component}. Replaces ${old.partNumber}.`,
      price: Math.round(old.price * (85 + rng() * 30)) / 100,
      stock: rng() < 0.12 ? 0 : int(rng, 1, 240),
      specs: { ...old.specs },
      tags: [...old.tags],
      replaces: old.id,
    };
    parts.push(part);
    return part;
  };

  return { make, mirror, supersede };
}
