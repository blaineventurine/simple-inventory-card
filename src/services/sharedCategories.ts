import { CardContext } from '@/types/cardContext';
import { Services } from './services';

/**
 * Every category name the integration has (`manage_categories`). Categories are shared by all
 * inventories, so the item sheets offer the ones used elsewhere too, and a new item reuses a
 * name instead of starting a near-duplicate. Resolves to [] without the feature or when the
 * request fails (the picker keeps this inventory's own categories); never rejects.
 */
export async function sharedCategoryNames(
  context: Pick<CardContext, 'capabilities'>,
  services: Pick<Services, 'listCategories'>,
): Promise<string[]> {
  if (!context.capabilities.manageCategories) {
    return [];
  }
  try {
    return (await services.listCategories()).map((category) => category.name);
  } catch (error) {
    console.warn(
      'Simple Inventory: list_categories failed; the picker offers this inventory’s categories only:',
      error,
    );
    return [];
  }
}
