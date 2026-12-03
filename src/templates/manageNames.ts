import { NameKind, NameUsage } from '@/types/nameUsage';
import { TranslationData } from '@/types/translatableComponent';
import { TranslationManager } from '@/services/translationManager';
import { ACTIONS, ELEMENTS } from '../utils/constants';
import { RenameOutcome } from '../utils/nameChange';
import { Utilities } from '../utils/utilities';
import { button, iconButton } from './primitives';
import { sheet } from './sheet';

/** What the locations & categories sheet shows. */
export interface ManageNamesView {
  tab: NameKind;
  /** The Categories tab is offered (`manage_categories`). */
  showCategories: boolean;
  /** The tab's names, sorted by the integration; undefined while they load. */
  names: readonly NameUsage[] | undefined;
  /** Why the names could not be loaded. */
  error: string | undefined;
  /** The name whose row is an open rename form. */
  editing: string | undefined;
}

/** A `manage.<key>` translation; not sanitized. */
function t(
  translations: TranslationData,
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
): string {
  return TranslationManager.localize(translations, `manage.${key}`, params, fallback);
}

const esc = (text: string): string => Utilities.sanitizeHtml(text);

export function createManageNamesSheet(
  view: ManageNamesView,
  translations: TranslationData,
): string {
  return sheet({
    id: ELEMENTS.MANAGE_NAMES_MODAL,
    title: t(translations, 'title', 'Locations & categories'),
    closeLabel: TranslationManager.localize(translations, 'modal.close', undefined, 'Close'),
    bodyHtml: manageNamesBody(view, translations),
    actionsHtml: '',
    className: 'manage-names',
  });
}

/** The sheet body: tabs (with categories) over a panel of the categories note and the list. */
export function manageNamesBody(view: ManageNamesView, translations: TranslationData): string {
  const hint =
    view.tab === 'categories'
      ? `<p class="manage-names__hint">${esc(
          t(
            translations,
            'categories_shared',
            'Categories are shared by all inventories: a change here applies to every one of them.',
          ),
        )}</p>`
      : '';
  const content = `${hint}${list(view, translations)}`;
  return view.showCategories
    ? `${tabs(view.tab, translations)}<div id="${ELEMENTS.MANAGE_NAMES_PANEL}" role="tabpanel">${content}</div>`
    : content;
}

function tabs(active: NameKind, translations: TranslationData): string {
  const tab = (kind: NameKind, label: string): string => {
    const selected = kind === active;
    return `<button type="button" class="si-tone-primary history-tab${selected ? ' si-tint active' : ''}" role="tab" aria-selected="${String(selected)}" aria-controls="${ELEMENTS.MANAGE_NAMES_PANEL}" data-action="${ACTIONS.MANAGE_NAMES_TAB}" data-tab="${kind}">${esc(label)}</button>`;
  };
  return `<div class="history-tabs" role="tablist">${tab('locations', t(translations, 'tab_locations', 'Locations'))}${tab('categories', t(translations, 'tab_categories', 'Categories'))}</div>`;
}

function status(text: string, error = false): string {
  return `<p class="manage-names__status${error ? ' manage-names__status--error' : ''}">${esc(text)}</p>`;
}

function list(view: ManageNamesView, translations: TranslationData): string {
  if (view.error !== undefined) {
    return status(
      t(translations, 'load_failed', `Could not load the list: ${view.error}`, {
        error: view.error,
      }),
      true,
    );
  }
  if (view.names === undefined) {
    return status(t(translations, 'loading', 'Loading…'));
  }
  if (view.names.length === 0) {
    return status(
      view.tab === 'locations'
        ? t(
            translations,
            'empty_locations',
            'No locations yet. One is created when an item names it.',
          )
        : t(
            translations,
            'empty_categories',
            'No categories yet. One is created when an item names it.',
          ),
    );
  }
  const rows = view.names
    .map((usage) =>
      usage.name === view.editing ? editRow(usage, translations) : row(usage, translations),
    )
    .join('');
  return `<ul class="manage-names__list">${rows}</ul>`;
}

function itemCount(count: number, translations: TranslationData): string {
  return count === 0
    ? t(translations, 'unused', 'Unused')
    : t(translations, 'item_count', `${count} item${count === 1 ? '' : 's'}`, { count });
}

function row(usage: NameUsage, translations: TranslationData): string {
  const name = usage.name;
  return `
    <li class="manage-names__row">
      <span class="manage-names__name">${esc(name)}</span>
      <span class="manage-names__count">${esc(itemCount(usage.item_count, translations))}</span>
      ${iconButton({
        icon: 'mdi:pencil-outline',
        label: t(translations, 'rename_label', `Rename ${name}`, { name }),
        attrs: { 'data-action': ACTIONS.MANAGE_NAMES_RENAME, 'data-name': name },
      })}
      ${iconButton({
        icon: 'mdi:delete-outline',
        label: t(translations, 'delete_label', `Delete ${name}`, { name }),
        className: 'manage-names__delete',
        attrs: { 'data-action': ACTIONS.MANAGE_NAMES_DELETE, 'data-name': name },
      })}
    </li>`;
}

function editRow(usage: NameUsage, translations: TranslationData): string {
  const name = usage.name;
  const label = t(translations, 'new_name', `New name for ${name}`, { name });
  return `
    <li class="manage-names__row manage-names__row--editing">
      <input type="text" id="${ELEMENTS.MANAGE_NAMES_INPUT}" class="manage-names__input" value="${esc(name)}" aria-label="${esc(label)}" aria-describedby="${ELEMENTS.MANAGE_NAMES_NOTE}" autocomplete="off" />
      <p id="${ELEMENTS.MANAGE_NAMES_NOTE}" class="manage-names__note" aria-live="polite"></p>
      <div class="manage-names__edit-actions">
        ${button({
          kind: 'text',
          label: TranslationManager.localize(translations, 'modal.cancel', undefined, 'Cancel'),
          attrs: { 'data-action': ACTIONS.MANAGE_NAMES_CANCEL },
        })}
        ${button({
          kind: 'filled',
          label: t(translations, 'rename', 'Rename'),
          disabled: true,
          attrs: { id: ELEMENTS.MANAGE_NAMES_SAVE, 'data-action': ACTIONS.MANAGE_NAMES_SAVE },
        })}
      </div>
    </li>`;
}

/** The rename row's note for `outcome` (plain text; '' when there is nothing to say). */
export function renameNote(
  outcome: RenameOutcome,
  tab: NameKind,
  oldName: string,
  translations: TranslationData,
): string {
  switch (outcome.kind) {
    case 'invalid':
      return outcome.reason === 'blank'
        ? t(translations, 'note_blank', 'Enter a name.')
        : t(translations, 'note_comma', 'A name cannot contain a comma.');
    case 'merge': {
      const target = outcome.into.name;
      const params = { target, name: oldName };
      return tab === 'locations'
        ? t(
            translations,
            'note_merge_location',
            `"${target}" already exists, so "${oldName}" will be merged into it: its items and stock move there, and stock with the same expiry date and price is combined.`,
            params,
          )
        : t(
            translations,
            'note_merge_category',
            `"${target}" already exists, so "${oldName}" will be merged into it in every inventory.`,
            params,
          );
    }
    case 'rename':
    case 'unchanged':
      return '';
  }
}

/** The rename row's save button text: Merge when the name exists, otherwise Rename. */
export function saveLabel(outcome: RenameOutcome, translations: TranslationData): string {
  return outcome.kind === 'merge'
    ? t(translations, 'merge', 'Merge')
    : t(translations, 'rename', 'Rename');
}

/** The `confirm()` text for deleting a name that items use. */
export function deleteConfirmation(
  tab: NameKind,
  usage: NameUsage,
  translations: TranslationData,
): string {
  const count = usage.item_count;
  const items = `${count} item${count === 1 ? '' : 's'}`;
  const params = { name: usage.name, count };
  return tab === 'locations'
    ? t(
        translations,
        'confirm_delete_location',
        `Delete "${usage.name}"? It is used by ${items}. Stock stored there is kept, without a location.`,
        params,
      )
    : t(
        translations,
        'confirm_delete_category',
        `Delete "${usage.name}" from ${items} in every inventory?`,
        params,
      );
}
