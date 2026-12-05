/** Home close board visibility windows (America/New_York). */

const ET_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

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
