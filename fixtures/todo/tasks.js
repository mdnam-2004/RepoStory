const tasks = [];
export function findTasks() { return tasks.slice(); }
export function addTask(text) {
  const task = { id: tasks.length + 1, text };
  tasks.push(task);
  return task;
}
