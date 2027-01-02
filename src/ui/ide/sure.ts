import { el, row } from '../dom';

/** Deleting a file can't be undone, so it asks first. */
export function isSure(name: string): Promise<boolean> {
  const dialog = el('dialog', { className: 'sure' });
  dialog.append(
    el('h2', { textContent: `Delete ${name}?` }),
    el('p', { textContent: 'Its code will be gone. You can’t undo this.' }),
    row(
      el('button', {
        textContent: 'Delete',
        className: 'danger',
        onclick: () => dialog.close('yes'),
      }),
      el('button', { textContent: 'Keep it', onclick: () => dialog.close(), autofocus: true }),
    ),
  );
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    };
  });
}
