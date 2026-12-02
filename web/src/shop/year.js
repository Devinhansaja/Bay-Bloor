// This year in Toronto, so "2026" on the page becomes 2027 on 1 January by itself.
export const YEAR = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric" }).format(new Date()));
