import type { Reading } from '../../shared/reading';

export async function loadReadings(): Promise<Reading[]> {
  const response = await fetch('/api/readings');
  if (!response.ok) throw new Error('Could not read measurements');
  return response.json();
}

export async function sendReading(celsius: number) {
  return fetch('/api/readings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ celsius })
  });
}
