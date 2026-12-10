// This year in Toronto, so "2026" on the page becomes 2027 on 1 January by itself.
const today = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "numeric" })
  .formatToParts(new Date()).map((p) => [p.type, Number(p.value)]));
export const YEAR = today.year;

// The collection's name: near the end of the year it covers the next year too, such as "2026/2027" in November and December.
export const COLLECTION = today.month >= 11 ? `${YEAR}/${YEAR + 1}` : `${YEAR}`;
