import { describe, it, expect } from 'vitest';
import { nocaseKey, renameOutcome, renamedSelection } from '../../src/utils/nameChange';
import { NameUsage } from '../../src/types/nameUsage';

const names: NameUsage[] = [
  { name: 'Pantry', item_count: 3 },
  { name: 'Pnatry', item_count: 1 },
  { name: 'Äpfel', item_count: 1 },
];

describe('nocaseKey', () => {
  it('folds ASCII letters only, like SQLite NOCASE', () => {
    expect(nocaseKey('PanTRY')).toBe('pantry');
    expect(nocaseKey('ÄPFEL')).toBe('Äpfel');
  });
});

describe('renameOutcome', () => {
  it('rejects a blank name and a name with a comma', () => {
    expect(renameOutcome('Pnatry', '   ', names)).toEqual({ kind: 'invalid', reason: 'blank' });
    expect(renameOutcome('Pnatry', 'A, B', names)).toEqual({ kind: 'invalid', reason: 'comma' });
  });

  it('is unchanged for the same name, surrounding spaces ignored', () => {
    expect(renameOutcome('Pnatry', ' Pnatry ', names)).toEqual({ kind: 'unchanged' });
  });

  it('merges into another name that matches case-insensitively', () => {
    expect(renameOutcome('Pnatry', 'pantry', names)).toEqual({
      kind: 'merge',
      into: { name: 'Pantry', item_count: 3 },
    });
  });

  it('renames for a new name and for a change of case only', () => {
    expect(renameOutcome('Pnatry', 'Larder', names)).toEqual({ kind: 'rename' });
    expect(renameOutcome('Pantry', 'PANTRY', names)).toEqual({ kind: 'rename' });
  });

  it('does not merge names that differ only in a non-ASCII case (NOCASE keeps them apart)', () => {
    expect(renameOutcome('Pnatry', 'äpfel', names)).toEqual({ kind: 'rename' });
  });
});

describe('renamedSelection', () => {
  it('follows a rename, case-insensitively, keeping the order', () => {
    expect(renamedSelection(['Fridge', 'pnatry'], 'Pnatry', 'Larder')).toEqual([
      'Fridge',
      'Larder',
    ]);
  });

  it('drops a duplicate a merge creates', () => {
    expect(renamedSelection(['Pnatry', 'Pantry'], 'Pnatry', 'Pantry')).toEqual(['Pantry']);
  });

  it('drops a deleted name', () => {
    expect(renamedSelection(['Shed', 'Fridge'], 'Shed', undefined)).toEqual(['Fridge']);
  });
});
