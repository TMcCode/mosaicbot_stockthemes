const ET_SESSION_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
});

const ET_CALENDAR_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function etWeekdayMins(at: Date): { weekday: string; mins: number } | null {
  const parts = ET_SESSION_PARTS.formatToParts(at);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { weekday, mins: hour * 60 + minute };
}

function etCalendarDay(at: Date): { year: number; month: number; day: number; iso: string } | null {
  const iso = ET_CALENDAR_DAY.format(at);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    iso,
  };
}

function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const firstWeekday = first.getUTCDay(); // Sun=0
  const mondayBased = weekday; // Mon=0 to match Python helper; convert below
  const target = (mondayBased + 1) % 7; // JS Sun=0
  const delta = (target - firstWeekday + 7) % 7;
  const day = 1 + delta + (n - 1) * 7;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function lastWeekday(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0));
  const lastWeekdayJs = last.getUTCDay();
  const target = (weekday + 1) % 7;
  const delta = (lastWeekdayJs - target + 7) % 7;
  const day = last.getUTCDate() - delta;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoFromUtcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function observedFixedHoliday(year: number, month: number, day: number): string | null {
  const raw = new Date(Date.UTC(year, month - 1, day));
  const weekday = raw.getUTCDay();
  if (weekday === 6) raw.setUTCDate(raw.getUTCDate() - 1);
  if (weekday === 0) raw.setUTCDate(raw.getUTCDate() + 1);
  if (raw.getUTCFullYear() !== year) return null;
  return isoFromUtcDate(raw);
}

function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const ell = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * ell) / 451);
  const month = Math.floor((h + ell - 7 * m + 114) / 31);
  const day = ((h + ell - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const NYSE_HOLIDAYS_BY_YEAR = new Map<number, Set<string>>();

/** NYSE full-close dates for ``year`` (early closes stay trading days). */
export function nyseFullHolidayDates(year: number): Set<string> {
  const cached = NYSE_HOLIDAYS_BY_YEAR.get(year);
  if (cached) return cached;

  const holidays = new Set<string>();
  const newYear = new Date(Date.UTC(year, 0, 1));
  const newYearWeekday = newYear.getUTCDay();
  if (newYearWeekday === 0) holidays.add(`${year}-01-02`);
  else if (newYearWeekday !== 6) holidays.add(`${year}-01-01`);

  holidays.add(nthWeekday(year, 1, 0, 3));
  holidays.add(nthWeekday(year, 2, 0, 3));
  const goodFriday = easterSunday(year);
  goodFriday.setUTCDate(goodFriday.getUTCDate() - 2);
  holidays.add(isoFromUtcDate(goodFriday));
  holidays.add(lastWeekday(year, 5, 0));
  for (const observed of [
    observedFixedHoliday(year, 6, 19),
    observedFixedHoliday(year, 7, 4),
    observedFixedHoliday(year, 12, 25),
  ]) {
    if (observed) holidays.add(observed);
  }
  holidays.add(nthWeekday(year, 9, 0, 1));
  holidays.add(nthWeekday(year, 11, 3, 4));

  NYSE_HOLIDAYS_BY_YEAR.set(year, holidays);
  return holidays;
}

export function isUsEquityMarketClosed(at: Date = new Date()): boolean {
  const et = etWeekdayMins(at);
  if (!et || et.weekday === "Sat" || et.weekday === "Sun") return true;
  const day = etCalendarDay(at);
  if (!day) return false;
  return nyseFullHolidayDates(day.year).has(day.iso);
}

function isUsTradingWeekday(at: Date): boolean {
  const et = etWeekdayMins(at);
  if (!et || et.weekday === "Sat" || et.weekday === "Sun") return false;
  return !isUsEquityMarketClosed(at);
}

/** US premarket session: 4:00–9:30 AM ET on trading days. */
export function isUsPremarketSession(at: Date = new Date()): boolean {
  const et = etWeekdayMins(at);
  if (!et || !isUsTradingWeekday(at)) return false;
  return et.mins >= 4 * 60 && et.mins < 9 * 60 + 30;
}

/** US post-market session: 4:30–10:00 PM ET on trading days. */
export function isUsPostmarketSession(at: Date = new Date()): boolean {
  const et = etWeekdayMins(at);
  if (!et || !isUsTradingWeekday(at)) return false;
  return et.mins >= 16 * 60 + 30 && et.mins <= 22 * 60;
}

export function shouldShowPremarketColumn(at: Date = new Date()): boolean {
  return isUsPremarketSession(at);
}

export function shouldShowPostmarketColumn(at: Date = new Date()): boolean {
  return isUsPostmarketSession(at);
}

/** Drop Premarket/Postmarket columns outside their active ET sessions. */
export function withoutSessionOnlyColumnsUnlessActive<T extends string>(
  cols: readonly T[],
  at: Date = new Date(),
): T[] {
  let out = [...cols];
  if (!shouldShowPremarketColumn(at)) {
    out = out.filter((c) => c !== "Premarket");
  }
  if (!shouldShowPostmarketColumn(at)) {
    out = out.filter((c) => c !== "Postmarket");
  }
  return out;
}

/** @deprecated Prefer withoutSessionOnlyColumnsUnlessActive */
export function withoutPremarketUnlessActive<T extends string>(
  cols: readonly T[],
  at: Date = new Date(),
): T[] {
  return withoutSessionOnlyColumnsUnlessActive(cols, at);
}
