import { NameUsage } from '@/types/nameUsage';

/** What saving a location/category rename would do, as the integration decides it. */
export type RenameOutcome =
  | { kind: 'invalid'; reason: 'blank' | 'comma' }
  | { kind: 'unchanged' }
  | { kind: 'rename' }
  | { kind: 'merge'; into: NameUsage };

/**
 * The key the integration compares location and category names by: SQLite's `NOCASE`, which
 * folds ASCII letters only ("Pantry" = "PANTRY", "Äpfel" ≠ "äpfel"). Deliberately not `foldCase`
 * (Python's casefold): the merge note must predict what the database will do.
 */
export function nocaseKey(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

/**
 * Renaming `oldName` to `input` (trimmed, as the integration stores it): rejected (blank, or a
 * comma, which would split it everywhere names are comma lists), unchanged, a rename (a new
 * name, or a change of case only), or a merge into the other entry of `names` with that name.
 */
export function renameOutcome(
  oldName: string,
  input: string,
  names: readonly NameUsage[],
): RenameOutcome {
  const newName = input.trim();
  if (!newName) {
    return { kind: 'invalid', reason: 'blank' };
  }
  if (newName.includes(',')) {
    return { kind: 'invalid', reason: 'comma' };
  }
  if (newName === oldName) {
    return { kind: 'unchanged' };
  }
  const key = nocaseKey(newName);
  const oldKey = nocaseKey(oldName);
  const into = names.find((usage) => {
    const usageKey = nocaseKey(usage.name);
    return usageKey === key && usageKey !== oldKey;
  });
  return into ? { kind: 'merge', into } : { kind: 'rename' };
}

/**
 * A saved filter selection after `oldName` became `newName` (undefined: deleted): matching
 * entries are replaced (or dropped), order is kept, and a duplicate a merge creates is dropped.
 */
export function renamedSelection(
  selected: readonly string[],
  oldName: string,
  newName: string | undefined,
): string[] {
  const oldKey = nocaseKey(oldName);
  const result: string[] = [];
  for (const value of selected) {
    const next = nocaseKey(value) === oldKey ? newName : value;
    if (next !== undefined && !result.some((kept) => nocaseKey(kept) === nocaseKey(next))) {
      result.push(next);
    }
  }
  return result;
}
