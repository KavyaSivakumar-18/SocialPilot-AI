export function normalizeText(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function jaccardSimilarity(a, b) {
  const setA = new Set(normalizeText(a).split(' ').filter((w) => w.length > 2));
  const setB = new Set(normalizeText(b).split(' ').filter((w) => w.length > 2));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Filters out exact duplicates and near-identical captions.
 */
export function filterUniquePosts(candidates, existingCaptions = []) {
  const accepted = [];
  const seenExact = new Set(existingCaptions.map((c) => normalizeText(c)));
  const seenList = existingCaptions.slice();

  for (const item of candidates) {
    if (!item || !item.caption) continue;
    const norm = normalizeText(item.caption);
    if (!norm || seenExact.has(norm)) continue;

    // Reject if >82% word overlap with an already accepted post
    const tooSimilar = seenList.some((prev) => jaccardSimilarity(item.caption, prev) > 0.82);
    if (tooSimilar) continue;

    seenExact.add(norm);
    seenList.push(item.caption);
    accepted.push(item);
  }
  return accepted;
}
