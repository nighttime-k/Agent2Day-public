import { DEFAULT_LANGUAGE, DEFAULT_TIME_ZONE } from "../config/site";

const thaiDateFormatter = new Intl.DateTimeFormat(DEFAULT_LANGUAGE, {
  dateStyle: "long",
  timeZone: DEFAULT_TIME_ZONE,
});

export function formatPublicDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : thaiDateFormatter.format(date);
}
