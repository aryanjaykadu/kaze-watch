/** Splits a sentence into the word pieces MiniLM knows. */
export function wordPieces(vocab: string[]) {
  const ids = new Map(vocab.map((w, i) => [w, i]));
  const unknown = ids.get('[UNK]')!, start = ids.get('[CLS]')!, stop = ids.get('[SEP]')!;
  return (text: string, most = 48) => {
    const clean = text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[\p{Cc}\p{Cf}]/gu, ' ');
    const words = clean.replace(/([\p{P}\p{S}\u4e00-\u9fff])/gu, ' $1 ').split(/\s+/).filter(Boolean), out: number[] = [];
    for (const word of words) {
      const found: number[] = [];
      for (let i = 0; i < word.length;) {
        let j = word.length, id: number | undefined;
        while (j > i && (id = ids.get((i ? '##' : '') + word.slice(i, j))) === undefined) j--;
        if (id === undefined) { found.length = 0; found.push(unknown); break; }
        found.push(id); i = j;
      }
      out.push(...found);
    }
    return [start, ...out.slice(0, most - 2), stop];
  };
}
