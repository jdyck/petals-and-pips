export function startOfPeriod(period: "day" | "week" | "month", now: number) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  if (period === "week") date.setDate(date.getDate() - date.getDay());
  if (period === "month") date.setDate(1);
  return date.getTime();
}
