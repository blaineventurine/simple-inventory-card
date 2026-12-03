import { CSSResult, css } from 'lit-element';

/** The locations & categories sheet (`templates/manageNames.ts`); its tabs reuse `.history-tabs`. */
export const manageNamesStyles: CSSResult = css`
  .manage-names__hint,
  .manage-names__status {
    margin: 0 0 var(--si-space-3);
    font-size: var(--si-font-secondary);
    color: var(--secondary-text-color);
  }

  .manage-names__status--error {
    color: var(--error-color);
  }

  .manage-names__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manage-names__row {
    display: flex;
    align-items: center;
    gap: var(--si-space-2);
    min-height: var(--si-tap);
    border-bottom: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
  }

  .manage-names__row:last-child {
    border-bottom: none;
  }

  .manage-names__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--primary-text-color);
  }

  .manage-names__count {
    font-size: var(--si-font-secondary);
    white-space: nowrap;
    color: var(--secondary-text-color);
  }

  .manage-names__delete {
    color: var(--error-color);
  }

  .manage-names__row--editing {
    flex-wrap: wrap;
    padding: var(--si-space-2) 0;
  }

  /* Same outlined look as the sheet's .si-field inputs. */
  .manage-names__input {
    flex: 1 1 100%;
    box-sizing: border-box;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.4));
    border-radius: 8px;
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font: inherit;
    font-size: 16px;
  }

  .manage-names__input:focus {
    outline: 2px solid var(--primary-color);
    outline-offset: -1px;
  }

  .manage-names__note {
    flex: 1 1 100%;
    margin: 0;
    font-size: var(--si-font-secondary);
    color: var(--warning-color);
  }

  .manage-names__note--error {
    color: var(--error-color);
  }

  .manage-names__edit-actions {
    display: flex;
    flex: 1 1 100%;
    justify-content: flex-end;
    gap: var(--si-space-2);
  }
`;
