import { describe, it, expect } from 'vitest';
import { NO_CAPABILITIES, capabilitiesFrom } from '../../src/types/cardContext';

describe('capabilitiesFrom', () => {
  it('reports tile images when the integration lists tile_images', () => {
    expect(capabilitiesFrom(['item_images', 'tile_images']).tileImages).toBe(true);
  });

  it('has no tile images without the feature', () => {
    expect(capabilitiesFrom(['item_images']).tileImages).toBe(false);
    expect(NO_CAPABILITIES.tileImages).toBe(false);
  });

  it('reports location and category management from their features', () => {
    const both = capabilitiesFrom(['manage_locations', 'manage_categories']);
    expect(both.manageLocations).toBe(true);
    expect(both.manageCategories).toBe(true);

    const neither = capabilitiesFrom(['batches']);
    expect(neither.manageLocations).toBe(false);
    expect(neither.manageCategories).toBe(false);
    expect(NO_CAPABILITIES.manageLocations).toBe(false);
    expect(NO_CAPABILITIES.manageCategories).toBe(false);
  });
});
