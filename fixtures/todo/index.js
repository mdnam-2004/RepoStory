import express from 'express';
import { findTasks, addTask } from './tasks.js';

const api = express();
api.use(express.json());
export function listTasks(req, res) {
  return res.json(findTasks());
}
export function createTask(req, res) {
  return res.json(addTask(req.body.text));
}
api.get('/tasks', listTasks);
api.post('/tasks', createTask);
