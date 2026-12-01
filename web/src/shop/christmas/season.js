// The Christmas design turns itself on and off every year, using the date in Toronto.
// Dates are month * 100 + day, so 1120 is 20 November and 106 is 6 January.
const START = 1120;
const END = 106;
const CHRISTMAS = 1225;

const toronto = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "numeric", day: "numeric" });

export function christmasOn(date) {
  const part = Object.fromEntries(toronto.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  const today = part.month * 100 + part.day;
  if (today < START && today > END) return null; // outside the season
  if (today > CHRISTMAS || today <= END) return { greeting: "Happy New Year", countdown: "" };

  const days = Math.round((Date.UTC(part.year, 11, 25) - Date.UTC(part.year, part.month - 1, part.day)) / 86_400_000);
  const countdown = days === 0 ? "It's Christmas Day!" : days === 1 ? "1 day to Christmas" : `${days} days to Christmas`;
  return { greeting: "Merry Christmas", countdown };
}

/** The greeting and countdown, or null outside the season. */
export const christmas = christmasOn(new Date());
if (christmas) document.documentElement.dataset.season = "christmas";
