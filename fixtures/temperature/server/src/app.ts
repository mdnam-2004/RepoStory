import express from 'express';
import { readings } from './routes/readings';

export const app = express();
app.use(express.json());
app.use('/api', readings);
