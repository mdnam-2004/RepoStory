import type { Reading } from '../../../shared/reading';

const rows: Reading[] = [];

export function listReadings() {
  return [...rows];
}

export function saveReading(row: Reading) {
  rows.push(row);
}
