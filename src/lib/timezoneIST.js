/* Timezone utilities for Asia/Kolkata (IST)
 * Exports helpers used across the codebase:
 * - startOfISTDay, endOfISTDay, addISTDays
 * - startOfISTMonth, getISTMonthKey
 * - formatISTDate, daysBetweenISTDates, isBetweenIST
 */

const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toISTCalendarParts(date = new Date()) {
  const shifted = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

function createISTDateUtc(year, monthIndex, day, hours = 0, minutes = 0, seconds = 0, milliseconds = 0) {
  return new Date(Date.UTC(year, monthIndex, day, hours, minutes, seconds, milliseconds) - IST_OFFSET_MS);
}

export function startOfISTDay(date = new Date()) {
  const { year, month, day } = toISTCalendarParts(date);
  return createISTDateUtc(year, month, day, 0, 0, 0, 0);
}

export function endOfISTDay(date = new Date()) {
  return new Date(startOfISTDay(date).getTime() + DAY_MS - 1);
}

export function addISTDays(date = new Date(), days = 0) {
  return new Date(new Date(date).getTime() + Number(days || 0) * DAY_MS);
}

export function startOfISTMonth(date = new Date(), monthOffset = 0) {
  const { year, month } = toISTCalendarParts(date);
  return createISTDateUtc(year, month + Number(monthOffset || 0), 1, 0, 0, 0, 0);
}

export function getISTMonthKey(date = new Date()) {
  const { year, month } = toISTCalendarParts(date);
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

export function formatISTDate(date, options) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TIME_ZONE,
    ...options,
  }).format(new Date(date));
}

export function daysBetweenISTDates(laterDate, earlierDate) {
  return Math.floor((startOfISTDay(laterDate).getTime() - startOfISTDay(earlierDate).getTime()) / DAY_MS);
}

export function isBetweenIST(date, rangeStart, rangeEnd) {
  return date >= rangeStart && date <= rangeEnd;
}
