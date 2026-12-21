/** The shortest word that is worth a keyterm, in letters: "s", "se" and "mì" are not. */
const MIN_LETTERS = 3;

/**
 * The words of Product names to give the speech client as keyterms: each name split at whitespace and hyphens, each word
 * in lower case (it is said in the middle of a sentence), without the short ones, each once, in the order they first come.
 */
export function keytermsOf(names: readonly string[]): string[] {
  const words = new Set<string>();
  for (const name of names) {
    for (const part of name.split(/[\s-]+/)) {
      const word = part.toLocaleLowerCase("cs");
      if ([...word].length >= MIN_LETTERS) words.add(word);
    }
  }
  return [...words];
}
