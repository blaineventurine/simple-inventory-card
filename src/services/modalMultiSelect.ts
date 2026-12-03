import { ModalMultiSelectInitConfig } from '@/types/modalMultiSelect';

/** A picker's options and its re-list, kept per hidden input: the sheet DOM outlives one open. */
interface PickerState {
  options: Set<string>;
  rebuild: () => void;
}

const pickers = new WeakMap<HTMLInputElement, PickerState>();

export function initializeModalMultiSelect(config: ModalMultiSelectInitConfig): void {
  const root = config.shadowRoot ?? document;
  const hiddenInput = root.getElementById(config.id) as HTMLInputElement | null;
  const trigger = root.getElementById(`${config.id}-trigger`);
  const dropdown = root.getElementById(`${config.id}-dropdown`);
  const optionsContainer = root.getElementById(`${config.id}-options`);
  const newInput = root.getElementById(`${config.id}-new-input`) as HTMLInputElement | null;
  const addBtn = root.getElementById(`${config.id}-add-btn`);
  const chipsContainer = root.getElementById(`${config.id}-chips`);

  if (!hiddenInput || !trigger || !dropdown || !optionsContainer) {
    return;
  }

  let isOpen = false;
  // One option set per hidden input: the listeners bound on the first open keep using it, so
  // each open's options (and late additions) reach them.
  const state = pickers.get(hiddenInput) ?? {
    options: new Set<string>(),
    rebuild: () => undefined,
  };
  pickers.set(hiddenInput, state);
  const allOptions = state.options;
  allOptions.clear();
  config.options.forEach((option) => allOptions.add(option));

  // Merge any pre-selected values (from populateEditModal) into the options set
  const initialValue = hiddenInput.value.trim();
  if (initialValue) {
    initialValue
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((v) => allOptions.add(v));
  }

  // Arrow functions, not declarations: hoisted declarations lose the null guard above.
  // Parse initial value from hidden input
  const getSelected = (): string[] => {
    const val = hiddenInput.value.trim();
    if (!val) {
      return [];
    }
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  };

  const updateHiddenInput = (selected: string[]): void => {
    hiddenInput.value = selected.join(', ');
    // Let the modal react to the new value (e.g. batch merge notes follow the first location).
    hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const renderChips = (): void => {
    if (!chipsContainer) {
      return;
    }
    const selected = getSelected();
    const label = trigger.querySelector<HTMLElement>('.modal-multi-select-label');

    if (selected.length === 0) {
      chipsContainer.innerHTML = '';
      if (label) {
        label.hidden = false;
      }
      return;
    }

    if (label) {
      label.hidden = true;
    }
    chipsContainer.innerHTML = '';
    for (const value of selected) {
      const chip = document.createElement('span');
      chip.className = 'modal-multi-select-chip';
      chip.dataset.value = value;
      chip.appendChild(document.createTextNode(value));

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'modal-multi-select-chip-remove';
      removeBtn.dataset.value = value;
      removeBtn.textContent = '\u00d7';

      chip.appendChild(removeBtn);
      chipsContainer.appendChild(chip);
    }
  };

  const rebuildOptions = (): void => {
    const selected = getSelected();
    const sorted = Array.from(allOptions).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );
    optionsContainer.innerHTML = '';
    for (const option of sorted) {
      const label = document.createElement('label');
      label.className = 'modal-multi-select-option';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = option;
      input.checked = selected.includes(option);

      const span = document.createElement('span');
      span.textContent = option;

      label.appendChild(input);
      label.appendChild(span);
      optionsContainer.appendChild(label);
    }
  };

  state.rebuild = rebuildOptions;

  // Initialize: sync checkboxes with hidden input value
  rebuildOptions();
  renderChips();

  // The add/edit modal DOM is persistent and reopened without being
  // recreated, so guard against re-registering listeners on repeat opens.
  if (hiddenInput.hasAttribute('data-listeners-bound')) {
    return;
  }
  hiddenInput.setAttribute('data-listeners-bound', 'true');

  // Handle chip removal
  if (chipsContainer) {
    chipsContainer.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target as HTMLElement;
      if (target.classList.contains('modal-multi-select-chip-remove')) {
        const value = target.dataset.value;
        if (value) {
          const selected = getSelected().filter((s) => s !== value);
          updateHiddenInput(selected);
          rebuildOptions();
          renderChips();
        }
      }
    });
  }

  // Toggle dropdown
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    // Close all other modal multi-select dropdowns
    const allDropdowns = root.querySelectorAll('.modal-multi-select-dropdown');
    allDropdowns.forEach((d) => {
      if (d !== dropdown) {
        (d as HTMLElement).hidden = true;
      }
    });
    isOpen = !isOpen;
    dropdown.hidden = !isOpen;
  });

  // Handle checkbox changes
  optionsContainer.addEventListener('change', (e) => {
    const target = e.target as HTMLInputElement;
    if (target.type !== 'checkbox') {
      return;
    }

    const selected = getSelected();
    if (target.checked) {
      if (!selected.includes(target.value)) {
        selected.push(target.value);
      }
    } else {
      const idx = selected.indexOf(target.value);
      if (idx >= 0) {
        selected.splice(idx, 1);
      }
    }
    updateHiddenInput(selected);
    renderChips();
  });

  // Prevent dropdown close when clicking inside
  dropdown.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  // Add new option
  function addNewOption(): void {
    if (!newInput) {
      return;
    }
    const val = newInput.value.trim();
    if (!val) {
      return;
    }

    allOptions.add(val);
    const selected = getSelected();
    if (!selected.includes(val)) {
      selected.push(val);
    }
    updateHiddenInput(selected);
    rebuildOptions();
    renderChips();
    newInput.value = '';
  }

  if (addBtn) {
    addBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addNewOption();
    });
  }

  if (newInput) {
    newInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        addNewOption();
      }
    });
  }

  // Close on outside click
  root.addEventListener('click', (e) => {
    if (!trigger.contains(e.target as Node) && !dropdown.contains(e.target as Node)) {
      dropdown.hidden = true;
      isOpen = false;
    }
  });
}

/**
 * Add `options` to an initialized picker and re-list it (names that arrive after its sheet
 * opened, e.g. every category the integration has). A picker never initialized is left alone.
 */
export function addModalMultiSelectOptions(
  root: ShadowRoot | Document,
  id: string,
  options: readonly string[],
): void {
  const hiddenInput = root.getElementById(id);
  const state = hiddenInput instanceof HTMLInputElement ? pickers.get(hiddenInput) : undefined;
  if (!state) {
    return;
  }
  const before = state.options.size;
  options.forEach((option) => state.options.add(option));
  if (state.options.size > before) {
    state.rebuild();
  }
}
