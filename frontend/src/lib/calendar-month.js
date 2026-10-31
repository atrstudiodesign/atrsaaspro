// Start at day one before moving months so the 29th–31st cannot overflow.
export function calendarMonth(reference, offset = 0) {
  return new Date(reference.getFullYear(), reference.getMonth() + offset, 1);
}
