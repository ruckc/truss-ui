/** The initials an Avatar shows for a name: the first letters of its first two words, in capitals ("Ada Lovelace" → "AL"). */
export const initialsOf = (name: string): string => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
