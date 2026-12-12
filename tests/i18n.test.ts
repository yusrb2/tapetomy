import { describe, expect, it } from 'vitest';
import { en, id, localeSignal, setLocale, t, toggleLocale } from '../src/i18n';

function collectLeafEntries(
  obj: Record<string, unknown>,
  prefix = '',
): Array<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      entries.push({ key: path, value: v });
    } else if (v && typeof v === 'object') {
      entries.push(...collectLeafEntries(v as Record<string, unknown>, path));
    }
  }
  return entries;
}

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{(\w+)\}/g) ?? [];
  return [...matches].sort();
}

describe('bilingual i18n engine (id & en)', () => {
  it('has identical keys, non-empty strings, and matching placeholders between id and en', () => {
    const idEntries = collectLeafEntries(id as unknown as Record<string, unknown>);
    const enEntries = collectLeafEntries(en as unknown as Record<string, unknown>);

    const idKeys = idEntries.map((e) => e.key).sort();
    const enKeys = enEntries.map((e) => e.key).sort();
    expect(enKeys).toEqual(idKeys);

    const enMap = new Map(enEntries.map((e) => [e.key, e.value]));
    for (const { key, value: idVal } of idEntries) {
      const enVal = enMap.get(key);
      expect(idVal.trim().length, `Empty Indonesian string for ${key}`).toBeGreaterThan(0);
      expect(enVal?.trim().length, `Empty English string for ${key}`).toBeGreaterThan(0);
      expect(extractPlaceholders(enVal ?? ''), `Placeholder mismatch at ${key}`).toEqual(
        extractPlaceholders(idVal),
      );
    }
  });

  it('switches locales reactively via signals', () => {
    setLocale('id');
    expect(localeSignal.value).toBe('id');
    expect(t.value.player.play).toBe('Putar');

    const toggled = toggleLocale();
    expect(toggled).toBe('en');
    expect(localeSignal.value).toBe('en');
    expect(t.value.player.play).toBe('Play');
  });
});
