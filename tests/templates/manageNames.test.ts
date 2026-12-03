import { describe, it, expect, vi } from 'vitest';
import {
  ManageNamesView,
  createManageNamesSheet,
  deleteConfirmation,
  manageNamesBody,
  renameNote,
  saveLabel,
} from '../../src/templates/manageNames';
import { ACTIONS, ELEMENTS } from '../../src/utils/constants';

vi.mock('../../src/services/translationManager', () => import('../mocks/translationManager'));

const view = (overrides: Partial<ManageNamesView> = {}): ManageNamesView => ({
  tab: 'locations',
  showCategories: true,
  names: [
    { name: 'Fridge', item_count: 2 },
    { name: 'Pnatry', item_count: 1 },
    { name: 'Shed', item_count: 0 },
  ],
  error: undefined,
  editing: undefined,
  ...overrides,
});

function render(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
}

const rowTexts = (host: HTMLElement): string[] =>
  Array.from(host.querySelectorAll('.manage-names__row')).map((row) =>
    Array.from(row.querySelectorAll('.manage-names__name, .manage-names__count'))
      .map((part) => part.textContent)
      .join(' | '),
  );

describe('manage names sheet', () => {
  it('is a sheet with the manage id and the body', () => {
    const host = render(createManageNamesSheet(view(), {}));

    expect(host.querySelector(`#${ELEMENTS.MANAGE_NAMES_MODAL}.si-sheet`)).not.toBeNull();
    expect(host.querySelector('.si-sheet__title')?.textContent).toBe('Locations & categories');
    expect(host.querySelectorAll('.manage-names__row')).toHaveLength(3);
  });

  it('lists each name with its item count, or Unused', () => {
    expect(rowTexts(render(manageNamesBody(view(), {})))).toEqual([
      'Fridge | 2 items',
      'Pnatry | 1 item',
      'Shed | Unused',
    ]);
  });

  it('gives each row rename and delete actions carrying the name', () => {
    const host = render(manageNamesBody(view(), {}));
    const rename = host.querySelector<HTMLElement>(
      `[data-action="${ACTIONS.MANAGE_NAMES_RENAME}"]`,
    );
    const remove = host.querySelector<HTMLElement>(
      `[data-action="${ACTIONS.MANAGE_NAMES_DELETE}"]`,
    );

    expect(rename?.dataset.name).toBe('Fridge');
    expect(rename?.getAttribute('aria-label')).toBe('Rename Fridge');
    expect(remove?.dataset.name).toBe('Fridge');
  });

  it('escapes names', () => {
    const host = render(
      manageNamesBody(view({ names: [{ name: '<b>x</b>', item_count: 0 }] }), {}),
    );

    expect(host.querySelector('b')).toBeNull();
    expect(host.querySelector('.manage-names__name')?.textContent).toBe('<b>x</b>');
  });

  it('shows tabs only with categories, the active one selected, and the shared note on categories', () => {
    expect(
      render(manageNamesBody(view({ showCategories: false }), {})).querySelector('[role="tab"]'),
    ).toBeNull();

    const host = render(manageNamesBody(view({ tab: 'categories' }), {}));
    const tabs = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'));
    expect(tabs.map((tab) => [tab.dataset.tab, tab.getAttribute('aria-selected')])).toEqual([
      ['locations', 'false'],
      ['categories', 'true'],
    ]);
    expect(tabs.every((tab) => tab.dataset.action === ACTIONS.MANAGE_NAMES_TAB)).toBe(true);
    expect(host.querySelector('.manage-names__hint')?.textContent).toContain(
      'shared by all inventories',
    );
  });

  it('points the tabs at a panel holding the list, only when there are tabs', () => {
    const host = render(manageNamesBody(view({ tab: 'categories' }), {}));
    const panel = host.querySelector(`#${ELEMENTS.MANAGE_NAMES_PANEL}[role="tabpanel"]`);

    expect(
      Array.from(host.querySelectorAll('[role="tab"]')).map((tab) =>
        tab.getAttribute('aria-controls'),
      ),
    ).toEqual([ELEMENTS.MANAGE_NAMES_PANEL, ELEMENTS.MANAGE_NAMES_PANEL]);
    expect(panel?.querySelector('.manage-names__hint')).not.toBeNull();
    expect(panel?.querySelectorAll('.manage-names__row')).toHaveLength(3);
    expect(
      render(manageNamesBody(view({ showCategories: false }), {})).querySelector(
        '[role="tabpanel"]',
      ),
    ).toBeNull();
  });

  it('shows loading, the load failure and an empty list', () => {
    expect(render(manageNamesBody(view({ names: undefined }), {})).textContent).toContain(
      'Loading',
    );
    expect(render(manageNamesBody(view({ error: 'boom' }), {})).textContent).toContain(
      'Could not load the list: boom',
    );
    expect(render(manageNamesBody(view({ names: [] }), {})).textContent).toContain(
      'No locations yet',
    );
  });

  it('turns the edited row into an input with a disabled save and a cancel', () => {
    const host = render(manageNamesBody(view({ editing: 'Pnatry' }), {}));
    const input = host.querySelector<HTMLInputElement>(`#${ELEMENTS.MANAGE_NAMES_INPUT}`);
    const save = host.querySelector<HTMLButtonElement>(`#${ELEMENTS.MANAGE_NAMES_SAVE}`);

    expect(input?.value).toBe('Pnatry');
    expect(save?.disabled).toBe(true);
    expect(save?.dataset.action).toBe(ACTIONS.MANAGE_NAMES_SAVE);
    expect(host.querySelector(`[data-action="${ACTIONS.MANAGE_NAMES_CANCEL}"]`)).not.toBeNull();
    expect(host.querySelector(`#${ELEMENTS.MANAGE_NAMES_NOTE}`)).not.toBeNull();
  });
});

describe('rename note and label', () => {
  const into = { name: 'Pantry', item_count: 3 };

  it('explains a merge differently for locations and categories', () => {
    expect(renameNote({ kind: 'merge', into }, 'locations', 'Pnatry', {})).toContain(
      '"Pantry" already exists, so "Pnatry" will be merged into it: its items and stock move there',
    );
    expect(renameNote({ kind: 'merge', into }, 'categories', 'Pnatry', {})).toContain(
      'in every inventory',
    );
    expect(saveLabel({ kind: 'merge', into }, {})).toBe('Merge');
  });

  it('explains invalid names and says nothing for a plain rename', () => {
    expect(renameNote({ kind: 'invalid', reason: 'blank' }, 'locations', 'X', {})).toBe(
      'Enter a name.',
    );
    expect(renameNote({ kind: 'invalid', reason: 'comma' }, 'locations', 'X', {})).toBe(
      'A name cannot contain a comma.',
    );
    expect(renameNote({ kind: 'rename' }, 'locations', 'X', {})).toBe('');
    expect(saveLabel({ kind: 'rename' }, {})).toBe('Rename');
  });

  it('confirms a delete with what it does', () => {
    expect(deleteConfirmation('locations', { name: 'Shed', item_count: 2 }, {})).toBe(
      'Delete "Shed"? It is used by 2 items. Stock stored there is kept, without a location.',
    );
    expect(deleteConfirmation('categories', { name: 'Misc', item_count: 1 }, {})).toBe(
      'Delete "Misc" from 1 item in every inventory?',
    );
  });
});
