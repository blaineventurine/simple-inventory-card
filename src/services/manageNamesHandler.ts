import { ACTIONS, CSS_CLASSES, ELEMENTS } from '../utils/constants';
import { GetCardContext } from '@/types/cardContext';
import { NameKind } from '@/types/nameUsage';
import { InventoryResolver } from '../utils/inventoryResolver';
import { nocaseKey, renameOutcome, renamedSelection } from '../utils/nameChange';
import { withBusy } from '../utils/busy';
import {
  ManageNamesView,
  createManageNamesSheet,
  deleteConfirmation,
  manageNamesBody,
  renameNote,
  saveLabel,
} from '../templates/manageNames';
import { ActionGroup } from './actionRegistry';
import { Filters } from './filters';
import { Services, extractErrorMessage } from './services';
import { SHEET_CLOSED_EVENT, mountSheet, showSheet } from './modals/modalUIManager';

export type ManageNamesAction = (typeof ACTIONS)[
  | 'OPEN_MANAGE_NAMES'
  | 'MANAGE_NAMES_TAB'
  | 'MANAGE_NAMES_RENAME'
  | 'MANAGE_NAMES_CANCEL'
  | 'MANAGE_NAMES_SAVE'
  | 'MANAGE_NAMES_DELETE'];

export interface ManageNamesDeps {
  renderRoot: ShadowRoot;
  getContext: GetCardContext;
  services: Pick<
    Services,
    | 'listLocations'
    | 'listCategories'
    | 'renameLocation'
    | 'deleteLocation'
    | 'renameCategory'
    | 'deleteCategory'
  >;
  filters: Pick<Filters, 'getCurrentFilters' | 'saveFilters'>;
  /** Re-fetches and renders the card; runs when the sheet closes after a change. */
  renderCallback: () => void;
  /** Closes the header ⋮ menu the sheet was opened from. */
  closeOverflowMenu: () => void;
}

/** The card filter each tab's names appear in. */
const FILTER_KEY = { locations: 'location', categories: 'category' } as const;

/**
 * The locations & categories sheet: lists an inventory's locations (and, with
 * `manage_categories`, every category) with their item counts, and renames, merges or deletes
 * them through the integration's services. The sheet holds renders while open (`page`); after
 * a change the card re-renders once it closes. Service failures are toasted by Home Assistant.
 */
export class ManageNamesHandler {
  private view: ManageNamesView = {
    tab: 'locations',
    showCategories: false,
    names: undefined,
    error: undefined,
    editing: undefined,
  };
  /** A rename or delete went through since the sheet opened. */
  private changed = false;

  constructor(private readonly deps: ManageNamesDeps) {}

  handlers(): ActionGroup<ManageNamesAction> {
    return {
      [ACTIONS.OPEN_MANAGE_NAMES]: () => {
        this.deps.closeOverflowMenu();
        return this.open();
      },
      [ACTIONS.MANAGE_NAMES_TAB]: (control) => {
        const tab = control.dataset.tab;
        return tab === 'locations' || tab === 'categories' ? this.showTab(tab) : undefined;
      },
      [ACTIONS.MANAGE_NAMES_RENAME]: (control) => {
        this.edit(control.dataset.name);
      },
      [ACTIONS.MANAGE_NAMES_CANCEL]: () => {
        this.edit(undefined);
      },
      [ACTIONS.MANAGE_NAMES_SAVE]: (control) => withBusy(control, () => this.saveRename()),
      [ACTIONS.MANAGE_NAMES_DELETE]: (control) => {
        const name = control.dataset.name;
        return name === undefined ? undefined : withBusy(control, () => this.delete(name));
      },
    };
  }

  /** The rename input changed: refresh its note and its save button. */
  inputChanged(): void {
    const { editing, names, tab } = this.view;
    const input = this.element<HTMLInputElement>(ELEMENTS.MANAGE_NAMES_INPUT);
    const note = this.element(ELEMENTS.MANAGE_NAMES_NOTE);
    const save = this.element<HTMLButtonElement>(ELEMENTS.MANAGE_NAMES_SAVE);
    if (editing === undefined || !input || !note || !save) {
      return;
    }
    const translations = this.deps.getContext().translations;
    const outcome = renameOutcome(editing, input.value, names ?? []);
    note.textContent = renameNote(outcome, tab, editing, translations);
    note.classList.toggle('manage-names__note--error', outcome.kind === 'invalid');
    save.textContent = saveLabel(outcome, translations);
    // A save in flight keeps its button busy until it settles.
    if (!save.hasAttribute('data-processing')) {
      save.disabled = outcome.kind === 'invalid' || outcome.kind === 'unchanged';
    }
  }

  /** Enter in the rename input: what pressing its save button does, when it is enabled. */
  async submitInput(): Promise<void> {
    const save = this.element<HTMLButtonElement>(ELEMENTS.MANAGE_NAMES_SAVE);
    if (save && !save.disabled && !save.hasAttribute('data-processing')) {
      await withBusy(save, () => this.saveRename());
    }
  }

  private async open(): Promise<void> {
    const { renderRoot, getContext } = this.deps;
    const { translations, capabilities } = getContext();
    this.changed = false;
    this.view = {
      tab: 'locations',
      showCategories: capabilities.manageCategories,
      names: undefined,
      error: undefined,
      editing: undefined,
    };
    const modal = mountSheet(renderRoot, createManageNamesSheet(this.view, translations));
    modal.addEventListener(
      SHEET_CLOSED_EVENT,
      () => {
        if (this.changed) {
          this.deps.renderCallback();
        }
      },
      { once: true },
    );
    showSheet(renderRoot, modal);
    modal.querySelector<HTMLElement>(`.${CSS_CLASSES.MODAL_CONTENT}`)?.focus();
    await this.load();
  }

  private async showTab(tab: NameKind): Promise<void> {
    if (tab === this.view.tab) {
      return;
    }
    this.view = { ...this.view, tab, editing: undefined };
    await this.load();
  }

  private edit(name: string | undefined): void {
    this.view = { ...this.view, editing: name };
    this.renderBody();
  }

  /** (Re)loads the shown tab's names; a reply for a tab no longer shown is dropped. */
  private async load(): Promise<void> {
    const { tab } = this.view;
    this.view = { ...this.view, names: undefined, error: undefined };
    this.renderBody();
    const { services } = this.deps;
    try {
      const names =
        tab === 'locations'
          ? await services.listLocations(this.inventoryId())
          : await services.listCategories();
      if (this.view.tab !== tab) {
        return;
      }
      this.view = { ...this.view, names };
    } catch (error) {
      if (this.view.tab !== tab) {
        return;
      }
      this.view = { ...this.view, error: extractErrorMessage(error) };
    }
    this.renderBody();
  }

  private async saveRename(): Promise<void> {
    const { editing, names, tab } = this.view;
    const input = this.element<HTMLInputElement>(ELEMENTS.MANAGE_NAMES_INPUT);
    if (editing === undefined || !input) {
      return;
    }
    const outcome = renameOutcome(editing, input.value, names ?? []);
    if (outcome.kind !== 'rename' && outcome.kind !== 'merge') {
      return;
    }
    const newName = outcome.kind === 'merge' ? outcome.into.name : input.value.trim();
    const { services } = this.deps;
    const result =
      tab === 'locations'
        ? await services.renameLocation(this.inventoryId(), editing, newName)
        : await services.renameCategory(editing, newName);
    if (!result.success) {
      // The list may be stale (e.g. the name changed elsewhere): show what there is now, and
      // keep the form only while its name still exists.
      await this.load();
      if (!this.view.names?.some((usage) => nocaseKey(usage.name) === nocaseKey(editing))) {
        this.edit(undefined);
      }
      return;
    }
    this.view = { ...this.view, editing: undefined };
    await this.load();
    // A rename the stale list did not see as a merge still lands on the stored name's casing
    // (when the list reloaded is still this tab's).
    const reloaded = this.view.tab === tab ? this.view.names : undefined;
    const stored = reloaded?.find((usage) => nocaseKey(usage.name) === nocaseKey(newName));
    this.applied(tab, editing, stored?.name ?? newName);
  }

  private async delete(name: string): Promise<void> {
    const { names, tab } = this.view;
    const usage = names?.find((candidate) => candidate.name === name);
    if (
      usage &&
      usage.item_count > 0 &&
      !confirm(deleteConfirmation(tab, usage, this.deps.getContext().translations))
    ) {
      return;
    }
    const { services } = this.deps;
    const result =
      tab === 'locations'
        ? await services.deleteLocation(this.inventoryId(), name)
        : await services.deleteCategory(name);
    if (!result.success) {
      await this.load();
      return;
    }
    this.applied(tab, name, undefined);
    this.view = { ...this.view, editing: undefined };
    await this.load();
  }

  /**
   * A change to `tab`'s names went through: this card's filter follows it, and the card
   * re-renders when the sheet closes (at once when it already has).
   */
  private applied(tab: NameKind, oldName: string, newName: string | undefined): void {
    const { entity } = this.deps.getContext().config;
    const current = this.deps.filters.getCurrentFilters(entity);
    const key = FILTER_KEY[tab];
    current[key] = renamedSelection(current[key], oldName, newName);
    this.deps.filters.saveFilters(entity, current);
    const modal = this.element(ELEMENTS.MANAGE_NAMES_MODAL);
    if (modal?.classList.contains(CSS_CLASSES.SHOW)) {
      this.changed = true;
    } else {
      this.deps.renderCallback();
    }
  }

  private renderBody(): void {
    const modal = this.element(ELEMENTS.MANAGE_NAMES_MODAL);
    const body = modal?.querySelector('.si-sheet__body');
    if (!modal || !body) {
      return;
    }
    body.innerHTML = manageNamesBody(this.view, this.deps.getContext().translations);
    const input = this.element<HTMLInputElement>(ELEMENTS.MANAGE_NAMES_INPUT);
    if (input) {
      input.focus();
      input.select();
      this.inputChanged();
    } else if (!modal.contains(this.deps.renderRoot.activeElement)) {
      // The render replaced the control that had focus; keep focus inside the dialog.
      modal.querySelector<HTMLElement>(`.${CSS_CLASSES.MODAL_CONTENT}`)?.focus();
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- typed DOM lookup; callers name the element type
  private element<T extends HTMLElement = HTMLElement>(id: string): T | null {
    return this.deps.renderRoot.querySelector<T>(`#${id}`);
  }

  private inventoryId(): string {
    const { hass, config } = this.deps.getContext();
    return InventoryResolver.getInventoryId(hass, config.entity);
  }
}
