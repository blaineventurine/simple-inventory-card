import { describe, it, expect, vi } from 'vitest';
import { sharedCategoryNames } from '../../src/services/sharedCategories';
import { NO_CAPABILITIES } from '../../src/types/cardContext';
import { NameUsage } from '../../src/types/nameUsage';

const withCategories = { capabilities: { ...NO_CAPABILITIES, manageCategories: true } };

describe('sharedCategoryNames', () => {
  it('lists every category name the integration has', async () => {
    const listCategories = vi.fn<() => Promise<NameUsage[]>>().mockResolvedValue([
      { name: 'Bakery', item_count: 0 },
      { name: 'Dairy', item_count: 4 },
    ]);

    expect(await sharedCategoryNames(withCategories, { listCategories })).toEqual([
      'Bakery',
      'Dairy',
    ]);
  });

  it('asks nothing of an integration without manage_categories', async () => {
    const listCategories = vi.fn<() => Promise<NameUsage[]>>();

    expect(
      await sharedCategoryNames({ capabilities: NO_CAPABILITIES }, { listCategories }),
    ).toEqual([]);
    expect(listCategories).not.toHaveBeenCalled();
  });

  it('falls back to no extra names when the request fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const listCategories = vi
      .fn<() => Promise<NameUsage[]>>()
      .mockRejectedValue(new Error('offline'));

    expect(await sharedCategoryNames(withCategories, { listCategories })).toEqual([]);
  });
});
