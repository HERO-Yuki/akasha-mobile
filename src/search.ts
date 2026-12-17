function normalizeTitleText(text: string): string {
  const kanaOffset = 'ァ'.charCodeAt(0) - 'ぁ'.charCodeAt(0);
  return text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶヽヾ]/g, (kana) =>
    String.fromCharCode(kana.charCodeAt(0) - kanaOffset),
  );
}

export function matchesTitle(title: string, query: string): boolean {
  const normalizedTitle = normalizeTitleText(title);
  const terms = normalizeTitleText(query).match(/\S+/g) ?? [];
  return terms.every((term) => normalizedTitle.includes(term));
}
