export type MarketSessionState =
  | "PRE_OPEN"
  | "OPEN"
  | "POST_CLOSE"
  | "CLOSED_WEEKEND"
  | "CLOSED_HOLIDAY"
  | "CLOSED_AFTER_HOURS";

export interface MarketStatusResult {
  timezone: "Asia/Kolkata";
  istDate: string;
  istTime: string;
  dayOfWeek: string;
  session: MarketSessionState;
  sessionLabel: string;
  isOpen: boolean;
  holidayName: string | null;
  nextEvent: string;
  dataStatus: "UNAVAILABLE" | "LIVE" | "DELAYED" | "HISTORICAL";
}

/**
 * Known NSE/BSE trading holidays (YYYY-MM-DD in Asia/Kolkata).
 * In production this is synced from the exchange holiday master API.
 */
const NSE_HOLIDAYS: Record<string, string> = {
  "2026-01-26": "Republic Day",
  "2026-03-03": "Holi",
  "2026-03-26": "Shri Ram Navami",
  "2026-03-31": "Shri Mahavir Jayanti",
  "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
  "2026-05-01": "Maharashtra Day",
  "2026-05-28": "Bakri Id",
  "2026-06-26": "Muharram",
  "2026-09-14": "Ganesh Chaturthi",
  "2026-10-02": "Mahatma Gandhi Jayanti",
  "2026-10-20": "Dussehra",
  "2026-11-08": "Diwali Laxmi Pujan",
  "2026-11-10": "Diwali-Balipratipada",
  "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
  "2026-12-25": "Christmas",
};

/**
 * Deterministically computes the Indian equity market (NSE/BSE) session
 * for a given instant using Asia/Kolkata wall-clock time.
 */
export function getIndianMarketStatus(
  now: Date = new Date(),
  feedStatus: "UNAVAILABLE" | "LIVE" | "DELAYED" | "HISTORICAL" = "UNAVAILABLE",
): MarketStatusResult {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = Number(get("hour") === "24" ? "0" : get("hour"));
  const minute = Number(get("minute"));
  const second = Number(get("second"));
  const dayOfWeek = get("weekday");

  const istDate = `${year}-${month}-${day}`;
  const istTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
  const minutesSinceMidnight = hour * 60 + minute;

  if (dayOfWeek === "Sat" || dayOfWeek === "Sun") {
    return {
      timezone: "Asia/Kolkata",
      istDate,
      istTime,
      dayOfWeek,
      session: "CLOSED_WEEKEND",
      sessionLabel: "Market closed (Weekend)",
      isOpen: false,
      holidayName: null,
      nextEvent: "Opens Monday 09:15 IST",
      dataStatus: feedStatus,
    };
  }

  const holidayName = NSE_HOLIDAYS[istDate] ?? null;
  if (holidayName) {
    return {
      timezone: "Asia/Kolkata",
      istDate,
      istTime,
      dayOfWeek,
      session: "CLOSED_HOLIDAY",
      sessionLabel: `Market holiday (${holidayName})`,
      isOpen: false,
      holidayName,
      nextEvent: "Opens next trading day 09:15 IST",
      dataStatus: feedStatus,
    };
  }

  // Pre-open: 09:00 to 09:08 IST
  if (minutesSinceMidnight >= 540 && minutesSinceMidnight < 548) {
    return {
      timezone: "Asia/Kolkata",
      istDate,
      istTime,
      dayOfWeek,
      session: "PRE_OPEN",
      sessionLabel: "Pre-open session",
      isOpen: false,
      holidayName: null,
      nextEvent: "Continuous trading starts at 09:15 IST",
      dataStatus: feedStatus,
    };
  }

  // Normal continuous session: 09:15 to 15:30 IST
  if (minutesSinceMidnight >= 555 && minutesSinceMidnight < 930) {
    return {
      timezone: "Asia/Kolkata",
      istDate,
      istTime,
      dayOfWeek,
      session: "OPEN",
      sessionLabel: "Market open (NSE/BSE)",
      isOpen: true,
      holidayName: null,
      nextEvent: "Market closes at 15:30 IST",
      dataStatus: feedStatus,
    };
  }

  // Post-close session: 15:40 to 16:00 IST
  if (minutesSinceMidnight >= 940 && minutesSinceMidnight < 960) {
    return {
      timezone: "Asia/Kolkata",
      istDate,
      istTime,
      dayOfWeek,
      session: "POST_CLOSE",
      sessionLabel: "Post-close session",
      isOpen: false,
      holidayName: null,
      nextEvent: "Closes at 16:00 IST",
      dataStatus: feedStatus,
    };
  }

  const nextEvent =
    minutesSinceMidnight < 540
      ? "Pre-open at 09:00 IST · Opens 09:15 IST"
      : "Opens next trading day 09:15 IST";

  return {
    timezone: "Asia/Kolkata",
    istDate,
    istTime,
    dayOfWeek,
    session: "CLOSED_AFTER_HOURS",
    sessionLabel: "Market closed",
    isOpen: false,
    holidayName: null,
    nextEvent,
    dataStatus: feedStatus,
  };
}
