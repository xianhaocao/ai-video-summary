import { Task, TaskStatus, TaskProgress, SentimentAnalysisResult, SummaryTimelineItem } from '../types/task';

// 简单的内存任务存储，生产环境应该使用数据库
const tasks: Map<string, Task> = new Map();

export const createTask = (id: string): Task => {
  const task: Task = {
    id,
    status: 'pending',
    progress: { step: 'uploading', percentage: 0 },
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  tasks.set(id, task);
  return task;
};

export const updateTaskStatus = (id: string, status: TaskStatus): Task | undefined => {
  const task = tasks.get(id);
  if (!task) return undefined;
  
  const updatedTask = { ...task, status, updatedAt: new Date() };
  tasks.set(id, updatedTask);
  return updatedTask;
};

export const updateTaskProgress = (id: string, progress: TaskProgress): Task | undefined => {
  const task = tasks.get(id);
  if (!task) return undefined;
  
  const updatedTask = { ...task, progress, updatedAt: new Date() };
  tasks.set(id, updatedTask);
  return updatedTask;
};

export const updateTaskResult = (id: string, result: string, sentiment?: SentimentAnalysisResult, timeline?: SummaryTimelineItem[]): Task | undefined => {
  const task = tasks.get(id);
  if (!task) return undefined;
  
  const updatedTask = { ...task, result, sentiment, timeline, status: 'completed' as const, updatedAt: new Date() };
  tasks.set(id, updatedTask);
  return updatedTask;
};

export const updateTaskError = (id: string, error: string): Task | undefined => {
  const task = tasks.get(id);
  if (!task) return undefined;
  
  const updatedTask = { ...task, error, status: 'failed' as const, updatedAt: new Date() };
  tasks.set(id, updatedTask);
  return updatedTask;
};

export const updateTaskFull = (id: string, updates: Partial<Task>): Task | undefined => {
  const task = tasks.get(id);
  if (!task) return undefined;
  
  const updatedTask = { ...task, ...updates, updatedAt: new Date() };
  tasks.set(id, updatedTask);
  return updatedTask;
};

export const getTask = (id: string): Task | undefined => {
  return tasks.get(id);
};

export const getTasks = (): Task[] => {
  return Array.from(tasks.values());
};