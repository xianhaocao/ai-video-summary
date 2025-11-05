import Bull from 'bull';
import Redis from 'ioredis';
import express from 'express';

// 创建Redis连接
const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
});

// 创建视频处理队列
export const videoQueue = new Bull('video-processing', {
  redis,
  defaultJobOptions: {
    attempts: 3, // 默认重试次数
    backoff: {
      type: 'exponential', // 指数退避策略
      delay: 1000, // 初始延迟1秒
    },
    removeOnComplete: true, // 完成后移除任务
    removeOnFail: false, // 失败后保留任务
    priority: 5, // 默认优先级 (1-10, 1最高)
  },
});

// 任务处理函数
export const processVideoJob = async (job: Bull.Job) => {
  const { file, taskId } = job.data;
  // 这里将调用现有的视频处理逻辑
  // 我们需要导入并调用processVideo函数
  const { processVideo } = await import('./videoProcessor');
  return processVideo(file, taskId);
};

// 启动队列处理器
videoQueue.process(processVideoJob);

export const getQueueJobs = async () => {
  return await videoQueue.getJobs(['waiting', 'active', 'completed', 'failed', 'delayed']);
};