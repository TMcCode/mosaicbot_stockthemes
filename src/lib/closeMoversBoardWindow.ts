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
 * Weekday 1D overnight: Mon–Fri from 16:00 ET through next morning 03:59 ET.
 * Fri close → Sat 04:00 hide. Hidden Mon early (post-weekend) and mid-session.
 */
export function isWeekdayCloseMoversBoardWindow(at: Date = new Date()): boolean {
  const p = etParts(at);
  const mins = minsOfDay(p);

  if (p.weekday === "Sat") {
    // Overnight from Friday close only.
    return mins < 4 * 60;
  }
  if (p.weekday === "Sun") return false;

  // Mon–Fri
  if (mins >= 16 * 60) return true;
  // Tue–Fri early morning = prior weekday overnight; Mon early is weekend board.
  if (mins < 4 * 60 && p.weekday !== "Mon") return true;
  return false;
}

/**
 * Weekend 10D board: Sat 06:00 ET through Mon 03:59 ET (hide at Mon 04:00).
 * Covers after Saturday drop/publish through the rest of the weekend.
 */
export function isWeekendCloseMoversBoardWindow(at: Date = new Date()): boolean {
  const p = etParts(at);
  const mins = minsOfDay(p);

  if (p.weekday === "Sat") return mins >= 6 * 60;
  if (p.weekday === "Sun") return true;
  if (p.weekday === "Mon") return mins < 4 * 60;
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
  // Early-morning overnight: prior ET calendar day (Fri if Sat before 4a).
  const probe = new Date(at.getTime() - 12 * 60 * 60 * 1000);
  return etCalendarDay(probe);
}

/**
 * True when ``as_of`` is a full timestamp on the weekday board's session day
 * at/after regular close. Midday same-day publishes must not open the board
 * (wall-clock after 4pm is not enough).
 */
export function isSessionCloseMoversAsOfReady(
  asOf: string | null | undefined,
  at: Date = new Date(),
): boolean {
  const sessionDay = weekdayCloseBoardSessionDay(at);
  if (!sessionDay) return false;
  const asOfDate = moversAsOfEtDate(asOf);
  if (!asOfDate) return false;
  if (etCalendarDay(asOfDate) !== sessionDay) return false;
  const mins = minsOfDay(etParts(asOfDate));
  return mins >= REGULAR_CLOSE_MINS;
}
