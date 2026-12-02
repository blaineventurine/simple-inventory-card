/** A location or category and how many items use it (`list_locations` / `list_categories`). */
export interface NameUsage {
  name: string;
  /** Items listing it (locations: or holding stock there); 0 means unused. */
  item_count: number;
}

/** Which names the locations & categories sheet shows. */
export type NameKind = 'locations' | 'categories';
