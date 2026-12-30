/** Home close board visibility windows (America/New_York). */

const ET_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const ET_CALENDAR_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Regular-session close — same cutoff as news_radar ``close_movers_gate``. */
export const REGULAR_CLOSE_MINS = 16 * 60;

/**
 * Overnight boards hide at 07:00 ET the next morning. Premarket 1D stays
 * prior-session close-to-close until the cash open, so the 1D close board
 * remains valid through this cutoff.
 */
export const CLOSE_BOARD_MORNING_HIDE_MINS = 7 * 60;

/** Weekend 10D board starts when the Friday 1D overnight board hides. */
export const WEEKEND_CLOSE_BOARD_START_MINS = CLOSE_BOARD_MORNING_HIDE_MINS;

type EtParts = {
  weekday: string;
  hour: number;
  minute: number;
};

function etParts(at: Date): EtParts {
  const bag: Record<string, string> = {};
  for (const p of ET_PARTS.formatToParts(at)) {
    if (p.type !== "literal") bag[p.type] = p.value;
  }
  return {
    weekday: bag.weekday || "",
    hour: Number(bag.hour),
    minute: Number(bag.minute),
  };
}

function minsOfDay(p: EtParts): number {
  return p.hour * 60 + p.minute;
}

function etCalendarDay(at: Date): string {
  return ET_CALENDAR_DAY.format(at);
}

/**
 * Weekday 1D overnight: Mon–Fri from 16:00 ET through next morning 06:59 ET.
 * Fri close → Sat 07:00 hide. Hidden Mon early (post-weekend) and mid-session.
 */
export function isWeekdayCloseMoversBoardWindow(at: Date = new Date()): boolean {
  const p = etParts(at);
  const mins = minsOfDay(p);

  if (p.weekday === "Sat") {
    // Overnight from Friday close only.
    return mins < CLOSE_BOARD_MORNING_HIDE_MINS;
  }
  if (p.weekday === "Sun") return false;

  // Mon–Fri
  if (mins >= 16 * 60) return true;
  // Tue–Fri early morning = prior weekday overnight; Mon early is weekend board.
  if (mins < CLOSE_BOARD_MORNING_HIDE_MINS && p.weekday !== "Mon") return true;
  return false;
}

/**
 * Weekend 10D board: Sat 07:00 ET through Mon 06:59 ET (hide at Mon 07:00).
 * Starts when the Friday overnight board hides; Saturday drop/publish can land earlier.
 */
export function isWeekendCloseMoversBoardWindow(at: Date = new Date()): boolean {
  const p = etParts(at);
  const mins = minsOfDay(p);

  if (p.weekday === "Sat") return mins >= WEEKEND_CLOSE_BOARD_START_MINS;
  if (p.weekday === "Sun") return true;
  if (p.weekday === "Mon") return mins < CLOSE_BOARD_MORNING_HIDE_MINS;
  return false;
}

/**
 * True when either the weekday 1D overnight board or the weekend 10D board should show.
 */
export function isCloseMoversBoardWindow(at: Date = new Date()): boolean {
  return isWeekdayCloseMoversBoardWindow(at) || isWeekendCloseMoversBoardWindow(at);
}

/**
 * Parse an ISO ``as_of`` to an America/New_York instant.
 * Date-only strings are rejected (no clock → cannot prove post-close).
 */
export function moversAsOfEtDate(asOf: string | null | undefined): Date | null {
  const raw = String(asOf || "").trim();
  if (!raw) return null;
  if (!raw.includes("T") && !raw.includes(" ")) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts);
}

/**
 * ET calendar day (YYYY-MM-DD) of the RTH session whose close the weekday
 * overnight board represents. Null when the weekday window is closed.
 */
export function weekdayCloseBoardSessionDay(at: Date = new Date()): string | null {
  if (!isWeekdayCloseMoversBoardWindow(at)) return null;
  const p = etParts(at);
  const mins = minsOfDay(p);
  if (mins >= REGULAR_CLOSE_MINS) return etCalendarDay(at);
  // Early-morning overnight: prior ET calendar day (Fri if Sat before 7a).
  const probe = new Date(at.getTime() - 12 * 60 * 60 * 1000);
  return etCalendarDay(probe);
}

/**
 * True when ``as_of`` proves the weekday close board is showing real close prints.
 * Same-evening: session-day timestamp at/after regular close.
 * Next morning through the 7a hide: also accept a pre-hide stamp on the new
 * calendar day — overnight Pages/slim rebuilds move ``as_of`` forward while 1D
 * is still prior-session close-to-close. Midday same-day publishes still fail.
 */
export function isSessionCloseMoversAsOfReady(
  asOf: string | null | undefined,
  at: Date = new Date(),
): boolean {
  const sessionDay = weekdayCloseBoardSessionDay(at);
  if (!sessionDay) return false;
  const asOfDate = moversAsOfEtDate(asOf);
  if (!asOfDate) return false;
  const asOfDay = etCalendarDay(asOfDate);
  const asOfMins = minsOfDay(etParts(asOfDate));
  if (asOfDay === sessionDay && asOfMins >= REGULAR_CLOSE_MINS) return true;

  const nowParts = etParts(at);
  if (minsOfDay(nowParts) >= CLOSE_BOARD_MORNING_HIDE_MINS) return false;
  return asOfDay === etCalendarDay(at) && asOfMins < CLOSE_BOARD_MORNING_HIDE_MINS;
}
