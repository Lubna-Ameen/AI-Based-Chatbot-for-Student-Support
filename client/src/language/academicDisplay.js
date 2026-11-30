export function displaySemester(value, t) {
  if (typeof value !== "string") return value;
  const period = /^(?:(Fall|Spring|Summer)\s+(\d{4})|(\d{4})\s+(Fall|Spring|Summer))$/i.exec(value.trim());
  if (!period) return value;
  const [, leadingSeason, trailingYear, leadingYear, trailingSeason] = period;
  const season = leadingSeason || trailingSeason;
  const year = trailingYear || leadingYear;
  const label = t(season[0].toUpperCase() + season.slice(1).toLowerCase());
  return t(value, `فصل ${label} ${year}`);
}
