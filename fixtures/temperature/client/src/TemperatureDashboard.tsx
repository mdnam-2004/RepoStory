import { useState } from 'react';
import { loadReadings, sendReading } from './readings';
import type { Reading } from '../../shared/reading';

export function StatusBadge({ count }: { count: number }) {
  return <output>{count} readings</output>;
}

export function TemperatureDashboard() {
  const [rows, setRows] = useState<Reading[]>([]);
  async function refresh() {
    setRows(await loadReadings());
  }
  async function submit() {
    await sendReading(80);
    await refresh();
  }
  return <main>
    <h1>Temperature station</h1>
    <StatusBadge count={rows.length} />
    <button onClick={refresh}>Read temperatures</button>
    <button onClick={submit}>Send 80 °C</button>
    <ul>{rows.map((r, i) => <li key={i}>{r.celsius} °C · {r.alert ? 'High' : 'Normal'}</li>)}</ul>
  </main>;
}
