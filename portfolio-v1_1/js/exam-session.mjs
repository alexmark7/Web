export function createPracticeRound({ questions, templates }, random = Math.random) {
  const entries = [...questions, ...templates];
  const integer = (minimum, maximum) => minimum + Math.floor(random() * (maximum - minimum + 1));

  for (let index = entries.length - 1; index > 0; index--) {
    const other = integer(0, index);
    [entries[index], entries[other]] = [entries[other], entries[index]];
  }

  return entries.map(entry => typeof entry === "function" ? entry(integer) : entry);
}
