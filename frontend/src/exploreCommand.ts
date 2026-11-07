/** Small, explicit grammar: airport search stays deterministic and local. */
export function exploreCommand(value: string) {
  const budgetPattern = /(?:under|below|up to|less than|â‚¹|rs\.?|inr)\s*(?:â‚¹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i;
  const match = value.match(budgetPattern);
  const amount = match ? Number(match[1].replaceAll(",", "")) * (match[2] ? 1000 : 1) : null;
  let query = value.replace(budgetPattern, "").replace(/\b(?:cheapest|flights?|routes?)\b/gi, "").trim();
  query = query.replace(/^anywhere\s+from\s+/i, "from ").replace(/\s+to\s+anywhere$/i, "");
  if (/\s+to\s+anywhere/i.test(value.replace(budgetPattern, "")) && !/^from\s/i.test(query)) query = `from ${query}`;
  return { query: query.replace(/\s+/g, " ").trim().replace(/,+$/, ""), budget: amount !== null && Number.isFinite(amount) ? String(amount) : "" };
}
