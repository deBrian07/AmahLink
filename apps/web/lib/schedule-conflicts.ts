type ScheduleSlot = {
  scheduleType: "ONE_TIME" | "DAILY" | "WEEKLY";
  localTime?: string | null;
  timezone: string;
  daysOfWeek: number[];
  startDate?: Date | null;
  endDate?: Date | null;
  oneTimeAt?: Date | null;
};

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function dateInRange(date: string, schedule: ScheduleSlot) {
  return (!schedule.startDate || date >= dateKey(schedule.startDate)) &&
    (!schedule.endDate || date <= dateKey(schedule.endDate));
}

function recurringDays(schedule: ScheduleSlot) {
  return schedule.scheduleType === "DAILY" ? new Set([0, 1, 2, 3, 4, 5, 6]) : new Set(schedule.daysOfWeek);
}

function recurringRangesOverlap(left: ScheduleSlot, right: ScheduleSlot) {
  const leftStart = left.startDate ? dateKey(left.startDate) : "0000-01-01";
  const rightStart = right.startDate ? dateKey(right.startDate) : "0000-01-01";
  const leftEnd = left.endDate ? dateKey(left.endDate) : "9999-12-31";
  const rightEnd = right.endDate ? dateKey(right.endDate) : "9999-12-31";
  return leftStart <= rightEnd && rightStart <= leftEnd;
}

function localParts(instant: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short"
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(value("weekday"));
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
    weekday
  };
}

function oneTimeHitsRecurring(oneTime: ScheduleSlot, recurring: ScheduleSlot) {
  if (!oneTime.oneTimeAt || !recurring.localTime) return false;
  const local = localParts(oneTime.oneTimeAt, recurring.timezone);
  return local.time === recurring.localTime &&
    dateInRange(local.date, recurring) &&
    recurringDays(recurring).has(local.weekday);
}

export function schedulesConflict(left: ScheduleSlot, right: ScheduleSlot) {
  if (left.scheduleType === "ONE_TIME" && right.scheduleType === "ONE_TIME") {
    return Boolean(left.oneTimeAt && right.oneTimeAt && left.oneTimeAt.getTime() === right.oneTimeAt.getTime());
  }
  if (left.scheduleType === "ONE_TIME") return oneTimeHitsRecurring(left, right);
  if (right.scheduleType === "ONE_TIME") return oneTimeHitsRecurring(right, left);
  if (!left.localTime || left.localTime !== right.localTime || !recurringRangesOverlap(left, right)) return false;
  const rightDays = recurringDays(right);
  return [...recurringDays(left)].some((day) => rightDays.has(day));
}
