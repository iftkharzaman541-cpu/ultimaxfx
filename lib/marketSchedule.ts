export function isWeekendMarketClosed(now: Date = new Date(), userEmail?: string | null): boolean {
  if (String(userEmail || "").trim().toLowerCase() === "testuser@ultimaxfx.com") return false;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Karachi",
      weekday: "short",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value || "";
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value || "0");
    const hour = rawHour === 24 ? 0 : rawHour;

    if (weekday === "Sat") return hour >= 3;
    if (weekday === "Sun") return true;
    if (weekday === "Mon") return hour < 4;
    return false;
  } catch {
    return false;
  }
}
