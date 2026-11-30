/** The address of a path on the public site: the site's address without a slash at the end, and the path. Null when the address is missing. */
export function publicUrl(site: string | undefined, path: string): string | null {
  const base = site?.replace(/\/+$/, "");
  return base ? `${base}${path}` : null;
}
