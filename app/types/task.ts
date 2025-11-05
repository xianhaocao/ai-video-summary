export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface TaskProgress {
  step: 'uploading' | 'extracting_audio' | 'transcribing' | 'generating_summary' | 'merging_summaries' | 'processing';
  percentage: number;
}

export interface Task {
  id: string;
  status: TaskStatus;
  progress: TaskProgress;
  result?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}