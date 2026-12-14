/** Lower case, without diacritics. NFD splits most marks off; `đ` has none to split, so it is mapped by hand. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d");
}
