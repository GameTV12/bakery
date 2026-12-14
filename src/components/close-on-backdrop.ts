/** What a click on the backdrop of a modal dialog is: a click whose target is the dialog itself, not its content. Closes it. */
export function closeOnBackdrop(event: React.MouseEvent<HTMLDialogElement>) {
  if (event.target === event.currentTarget) event.currentTarget.close();
}
