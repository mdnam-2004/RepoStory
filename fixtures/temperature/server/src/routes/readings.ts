import { Router } from 'express';
import type { Request, Response } from 'express';
import { validateReading } from '../services/validateReading';
import { evaluateAlert } from '../services/evaluateAlert';
import { listReadings, saveReading } from '../storage/readingStore';

export const readings = Router();

export function getReadings(_req: Request, res: Response) {
  return res.json(listReadings());
}

export function postReading(req: Request, res: Response) {
  const value = req.body?.celsius;
  if (!validateReading(value)) {
    return res.status(400).json({ error: 'Invalid temperature' });
  }
  const row = { celsius: value, alert: evaluateAlert(value) };
  saveReading(row);
  return res.status(201).json(row);
}

readings.get('/readings', getReadings);
readings.post('/readings', postReading);
