import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import {
  ManageNamesAction,
  ManageNamesDeps,
  ManageNamesHandler,
} from '../../src/services/manageNamesHandler';
import { hideSheet, setSheetHolds } from '../../src/services/modals/modalUIManager';
import { ACTIONS, CSS_CLASSES, ELEMENTS } from '../../src/utils/constants';
import { InventoryResolver } from '../../src/utils/inventoryResolver';
import { CardContext, Capabilities, NO_CAPABILITIES } from '../../src/types/cardContext';
import { FilterState } from '../../src/types/filterState';
import { NameUsage } from '../../src/types/nameUsage';
import { ServiceResult } from '../../src/types/serviceResult';
import type { AcquireHold } from '../../src/services/inventoryStore';
import { createMockCardContext, must } from '../testHelpers';

vi.mock('../../src/utils/inventoryResolver');

const LOCATIONS: NameUsage[] = [
  { name: 'Fridge', item_count: 2 },
  { name: 'Pantry', item_count: 3 },
  { name: 'Pnatry', item_count: 1 },
  { name: 'Shed', item_count: 0 },
];
const CATEGORIES: NameUsage[] = [
  { name: 'Dairy', item_count: 4 },
  { name: 'Diary', item_count: 1 },
];
const OK: ServiceResult = { success: true };

describe('ManageNamesHandler', () => {
  let root: ShadowRoot;
  let context: CardContext;
  let filterState: FilterState;
  let renderCallback: Mock<() => void>;
  let services: {
    listLocations: Mock<(inventoryId: string) => Promise<NameUsage[]>>;
    listCategories: Mock<() => Promise<NameUsage[]>>;
    renameLocation: Mock<
      (inventoryId: string, oldName: string, name: string) => Promise<ServiceResult>
    >;
    deleteLocation: Mock<(inventoryId: string, name: string) => Promise<ServiceResult>>;
    renameCategory: Mock<(oldName: string, name: string) => Promise<ServiceResult>>;
    deleteCategory: Mock<(name: string) => Promise<ServiceResult>>;
  };
  let filters: {
    getCurrentFilters: Mock<(entityId: string) => FilterState>;
    saveFilters: Mock<(entityId: string, filters: FilterState) => void>;
  };
  let closeOverflowMenu: Mock<() => void>;
  let handler: ManageNamesHandler;

  beforeEach(() => {
    root = document.createElement('div').attachShadow({ mode: 'open' });
    context = createMockCardContext();
    filterState = {
      category: [],
      expiry: [],
      location: [],
      quantity: [],
      searchText: '',
      showAdvanced: false,
    };
    renderCallback = vi.fn<() => void>();
    closeOverflowMenu = vi.fn<() => void>();
    services = {
      listLocations: vi
        .fn<(inventoryId: string) => Promise<NameUsage[]>>()
        .mockResolvedValue(LOCATIONS),
      listCategories: vi.fn<() => Promise<NameUsage[]>>().mockResolvedValue(CATEGORIES),
      renameLocation: vi
        .fn<(inventoryId: string, oldName: string, name: string) => Promise<ServiceResult>>()
        .mockResolvedValue(OK),
      deleteLocation: vi
        .fn<(inventoryId: string, name: string) => Promise<ServiceResult>>()
        .mockResolvedValue(OK),
      renameCategory: vi
        .fn<(oldName: string, name: string) => Promise<ServiceResult>>()
        .mockResolvedValue(OK),
      deleteCategory: vi.fn<(name: string) => Promise<ServiceResult>>().mockResolvedValue(OK),
    };
    filters = {
      getCurrentFilters: vi.fn<(entityId: string) => FilterState>(() => ({ ...filterState })),
      saveFilters: vi.fn<(entityId: string, filters: FilterState) => void>(),
    };
    vi.mocked(InventoryResolver.getInventoryId).mockReturnValue('inv');
    globalThis.confirm = vi.fn();
    const deps: ManageNamesDeps = {
      renderRoot: root,
      getContext: () => context,
      services,
      filters,
      renderCallback,
      closeOverflowMenu,
    };
    handler = new ManageNamesHandler(deps);
  });

  const run = (action: ManageNamesAction, control: HTMLElement): Promise<void> | void =>
    handler.handlers()[action](control, new Event('click'));

  async function open(capabilities: Partial<Capabilities> = {}): Promise<void> {
    context = createMockCardContext({
      capabilities: {
        ...NO_CAPABILITIES,
        manageLocations: true,
        manageCategories: true,
        ...capabilities,
      },
    });
    await run(ACTIONS.OPEN_MANAGE_NAMES, document.createElement('button'));
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- callers pick the element type
  const find = <T extends HTMLElement = HTMLElement>(selector: string): T | null =>
    root.querySelector<T>(selector);

  async function click(action: ManageNamesAction, name?: string): Promise<void> {
    const selector = `[data-action="${action}"]${name === undefined ? '' : `[data-name="${name}"]`}`;
    await run(action, must(find(selector), `no ${selector}`));
  }

  function type(value: string): void {
    must(find<HTMLInputElement>(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).value = value;
    handler.inputChanged();
  }

  const saveButton = (): HTMLButtonElement =>
    must(find<HTMLButtonElement>(`#${ELEMENTS.MANAGE_NAMES_SAVE}`));
  const note = (): string => must(find(`#${ELEMENTS.MANAGE_NAMES_NOTE}`)).textContent ?? '';
  const names = (): string[] =>
    Array.from(root.querySelectorAll('.manage-names__name')).map((el) => el.textContent ?? '');
  const sheet = (): HTMLElement => must(find(`#${ELEMENTS.MANAGE_NAMES_MODAL}`));

  it('opens on this inventory’s locations, closing the ⋮ menu, holding renders', async () => {
    const hold = vi.fn<AcquireHold>(() => () => undefined);
    setSheetHolds(root, hold);

    await open();

    expect(closeOverflowMenu).toHaveBeenCalled();
    expect(sheet().classList.contains('show')).toBe(true);
    expect(hold).toHaveBeenCalledWith('page', ELEMENTS.MANAGE_NAMES_MODAL);
    expect(services.listLocations).toHaveBeenCalledWith('inv');
    expect(names()).toEqual(['Fridge', 'Pantry', 'Pnatry', 'Shed']);
  });

  it('offers the categories tab only with manage_categories', async () => {
    await open({ manageCategories: false });
    expect(find('[role="tab"]')).toBeNull();
  });

  it('shows why the list could not load', async () => {
    services.listLocations.mockRejectedValue(new Error('boom'));
    await open();
    expect(sheet().textContent).toContain('Could not load the list: boom');
  });

  it('renames onto an existing name as a merge and follows it in the location filter', async () => {
    filterState.location = ['Pnatry', 'Fridge'];
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    expect(saveButton().disabled).toBe(true);

    type('pantry');
    expect(saveButton().disabled).toBe(false);
    expect(saveButton().textContent).toBe('Merge');
    expect(note()).toContain('"Pantry" already exists');

    services.listLocations.mockResolvedValue(LOCATIONS.filter((usage) => usage.name !== 'Pnatry'));
    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(services.renameLocation).toHaveBeenCalledWith('inv', 'Pnatry', 'Pantry');
    expect(filters.saveFilters).toHaveBeenCalledWith(
      'sensor.test_inventory',
      expect.objectContaining({ location: ['Pantry', 'Fridge'] }),
    );
    expect(find(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).toBeNull();
    expect(names()).toEqual(['Fridge', 'Pantry', 'Shed']);
  });

  it('renames a change of case only as a rename', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Shed');
    type('SHED');
    expect(saveButton().textContent).toBe('Rename');

    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(services.renameLocation).toHaveBeenCalledWith('inv', 'Shed', 'SHED');
  });

  it('refuses a name with a comma before calling anything', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Shed');
    type('Shed, Garage');

    expect(saveButton().disabled).toBe(true);
    expect(note()).toBe('A name cannot contain a comma.');
    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());
    expect(services.renameLocation).not.toHaveBeenCalled();
  });

  it('saves on Enter in the input', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');

    await handler.submitInput();

    expect(services.renameLocation).toHaveBeenCalledWith('inv', 'Pnatry', 'Larder');
  });

  it('keeps the form open and the filter alone when the service fails', async () => {
    filterState.location = ['Pnatry'];
    services.renameLocation.mockResolvedValue({ success: false, error: 'x' });
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');

    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(find(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).not.toBeNull();
    expect(services.listLocations).toHaveBeenCalledTimes(2);
    expect(filters.saveFilters).not.toHaveBeenCalled();
  });

  it('reloads the list and closes the form when the renamed name is gone after a failure', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');
    services.renameLocation.mockResolvedValue({ success: false, error: 'location_not_found' });
    services.listLocations.mockResolvedValue(LOCATIONS.filter((usage) => usage.name !== 'Pnatry'));

    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(find(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).toBeNull();
    expect(names()).toEqual(['Fridge', 'Pantry', 'Shed']);
    expect(filters.saveFilters).not.toHaveBeenCalled();
  });

  it('reloads the list when a delete fails', async () => {
    await open();
    services.deleteLocation.mockResolvedValue({ success: false, error: 'location_not_found' });
    services.listLocations.mockResolvedValue(LOCATIONS.filter((usage) => usage.name !== 'Shed'));

    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Shed');

    expect(names()).toEqual(['Fridge', 'Pantry', 'Pnatry']);
    expect(filters.saveFilters).not.toHaveBeenCalled();
  });

  it('follows the stored casing in the filter when a predicted rename merged', async () => {
    filterState.location = ['Pnatry'];
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('LARDER');
    services.listLocations.mockResolvedValue([
      ...LOCATIONS.filter((usage) => usage.name !== 'Pnatry'),
      { name: 'Larder', item_count: 3 },
    ]);

    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(filters.saveFilters).toHaveBeenCalledWith(
      'sensor.test_inventory',
      expect.objectContaining({ location: ['Larder'] }),
    );
  });

  it('cancels a rename', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    await click(ACTIONS.MANAGE_NAMES_CANCEL);
    expect(find(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).toBeNull();
  });

  it('confirms deleting a used location, and drops it from the filter', async () => {
    filterState.location = ['Fridge', 'Pantry'];
    await open();

    vi.mocked(globalThis.confirm).mockReturnValue(false);
    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Fridge');
    expect(services.deleteLocation).not.toHaveBeenCalled();

    vi.mocked(globalThis.confirm).mockReturnValue(true);
    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Fridge');
    expect(globalThis.confirm).toHaveBeenLastCalledWith(
      'Delete "Fridge"? It is used by 2 items. Stock stored there is kept, without a location.',
    );
    expect(services.deleteLocation).toHaveBeenCalledWith('inv', 'Fridge');
    expect(filters.saveFilters).toHaveBeenCalledWith(
      'sensor.test_inventory',
      expect.objectContaining({ location: ['Pantry'] }),
    );
  });

  it('deletes an unused location without asking', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Shed');
    expect(globalThis.confirm).not.toHaveBeenCalled();
    expect(services.deleteLocation).toHaveBeenCalledWith('inv', 'Shed');
  });

  it('manages the shared categories on their tab', async () => {
    filterState.category = ['Diary'];
    await open();
    await click(ACTIONS.MANAGE_NAMES_TAB);
    expect(services.listLocations).toHaveBeenCalledTimes(1);
    await run(ACTIONS.MANAGE_NAMES_TAB, must(find('[data-tab="categories"]')));

    expect(services.listCategories).toHaveBeenCalled();
    expect(find('.manage-names__hint')).not.toBeNull();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Diary');
    type('Dairy');
    await run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());

    expect(services.renameCategory).toHaveBeenCalledWith('Diary', 'Dairy');
    expect(filters.saveFilters).toHaveBeenCalledWith(
      'sensor.test_inventory',
      expect.objectContaining({ category: ['Dairy'] }),
    );
  });

  it('re-renders the card once on close after a change, and not after none', async () => {
    await open();
    hideSheet(sheet());
    expect(renderCallback).not.toHaveBeenCalled();

    await open();
    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Shed');
    hideSheet(sheet());
    expect(renderCallback).toHaveBeenCalledTimes(1);
  });

  /**
   * A promise and the function that settles it. Promise.withResolvers() is unavailable under
   * this project's TS lib target (< ES2024).
   */
  function held<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>((settle) => {
      resolve = settle;
    });
    return { promise, resolve };
  }

  it('updates the filter of the tab the change was made on, not the tab shown when it lands', async () => {
    filterState.location = ['Pnatry'];
    filterState.category = ['Pnatry'];
    const rename = held<ServiceResult>();
    services.renameLocation.mockReturnValue(rename.promise);
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');
    const saving = run(ACTIONS.MANAGE_NAMES_SAVE, saveButton());
    await run(ACTIONS.MANAGE_NAMES_TAB, must(find('[data-tab="categories"]')));

    rename.resolve(OK);
    await saving;

    expect(filters.saveFilters).toHaveBeenCalledWith(
      'sensor.test_inventory',
      expect.objectContaining({ location: ['Larder'], category: ['Pnatry'] }),
    );
  });

  it('keeps focus in the sheet after the rename form closes', async () => {
    document.body.appendChild(root.host);
    try {
      await open();
      await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
      await click(ACTIONS.MANAGE_NAMES_CANCEL);

      expect(root.activeElement).toBe(sheet().querySelector(`.${CSS_CLASSES.MODAL_CONTENT}`));
    } finally {
      root.host.remove();
    }
  });

  it('leaves focus on the close button when the list arrives', async () => {
    document.body.appendChild(root.host);
    try {
      const locations = held<NameUsage[]>();
      services.listLocations.mockReturnValue(locations.promise);
      context = createMockCardContext({
        capabilities: { ...NO_CAPABILITIES, manageLocations: true },
      });
      const opening = run(ACTIONS.OPEN_MANAGE_NAMES, document.createElement('button'));
      const close = must(sheet().querySelector<HTMLElement>(`.${CSS_CLASSES.CLOSE_BTN}`));
      close.focus();

      locations.resolve(LOCATIONS);
      await opening;

      expect(names()).toEqual(['Fridge', 'Pantry', 'Pnatry', 'Shed']);
      expect(root.activeElement).toBe(close);
    } finally {
      root.host.remove();
    }
  });

  it('does not redraw an open rename for a list reply that arrived for another tab', async () => {
    const categories = held<NameUsage[]>();
    services.listCategories.mockReturnValue(categories.promise);
    await open();
    const toCategories = run(ACTIONS.MANAGE_NAMES_TAB, must(find('[data-tab="categories"]')));
    await run(ACTIONS.MANAGE_NAMES_TAB, must(find('[data-tab="locations"]')));
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');

    categories.resolve(CATEGORIES);
    await toCategories;

    expect(must(find<HTMLInputElement>(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).value).toBe('Larder');
  });

  it('closes an open rename when another row is deleted', async () => {
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');

    await click(ACTIONS.MANAGE_NAMES_DELETE, 'Shed');

    expect(find(`#${ELEMENTS.MANAGE_NAMES_INPUT}`)).toBeNull();
  });

  it('does not save twice when Enter is pressed again during a save', async () => {
    const rename = held<ServiceResult>();
    services.renameLocation.mockReturnValue(rename.promise);
    await open();
    await click(ACTIONS.MANAGE_NAMES_RENAME, 'Pnatry');
    type('Larder');
    const first = handler.submitInput();
    type('Larders');
    const second = handler.submitInput();

    rename.resolve(OK);
    await Promise.all([first, second]);

    expect(services.renameLocation).toHaveBeenCalledTimes(1);
  });

  it('re-renders the card when a change lands after the sheet closed', async () => {
    const deletion = held<ServiceResult>();
    services.deleteLocation.mockReturnValue(deletion.promise);
    await open();
    const deleting = click(ACTIONS.MANAGE_NAMES_DELETE, 'Shed');
    hideSheet(sheet());

    deletion.resolve(OK);
    await deleting;

    expect(renderCallback).toHaveBeenCalledTimes(1);
  });
});
