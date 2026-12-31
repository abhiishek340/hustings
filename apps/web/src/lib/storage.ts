/** localStorage can be blocked; preferences then last for the page only. */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`hustings.${key}`);
  } catch {
    return null;
  }
}
export function remember(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(`hustings.${key}`);
    else localStorage.setItem(`hustings.${key}`, value);
  } catch {
    /* nothing to do */
  }
}
