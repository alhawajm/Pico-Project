export function latinDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)));
}

export function uploadNumberKey(value: string): string {
  const key = latinDigits(value.normalize("NFKC")).trim().toLowerCase().replace(/[_-]+/g, " ");
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, "") : key;
}

export function validUploadNumber(value: string): boolean {
  return /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,31}$/u.test(value.trim());
}

// These numbers identify names within an upload, never records in the database.
export function numberDrafts<T extends { serialNumber: string }>(current: T[], added: T[], reserved: string[] = []): T[] {
  const used = new Set([...current.map((draft) => draft.serialNumber), ...added.map((draft) => draft.serialNumber), ...reserved].map(uploadNumberKey).filter(Boolean));
  let next = 1;
  return [...current, ...added.map((draft) => {
    if (draft.serialNumber.trim()) return draft;
    while (used.has(String(next))) next++;
    const serialNumber = String(next++).padStart(3, "0");
    used.add(uploadNumberKey(serialNumber));
    return { ...draft, serialNumber };
  })];
}
