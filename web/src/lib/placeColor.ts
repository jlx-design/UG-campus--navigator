import type { Category, Location } from './types';
// A place's colour theme: its own colour if an editor set one, else its category's.
const HEX = /^#[0-9a-f]{6}$/i;
export function placeColor(loc: Location | null | undefined, categories: Category[]): string | null {
  if (!loc) return null;
  if (loc.theme_color && HEX.test(loc.theme_color)) return loc.theme_color;
  const c = categories.find(x => x.slug === loc.category)?.theme_color;
  return c && HEX.test(c) ? c : null;
}
