export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface TaskProgress {
  step: 'uploading' | 'extracting_audio' | 'transcribing' | 'generating_summary' | 'merging_summaries' | 'processing' | 'analyzing_sentiment' | 'generating_timeline';
  percentage: number;
}

export interface SentimentData {
  timestamp: number;
  joy: number;
  anger: number;
  sadness: number;
  fear: number;
  surprise: number;
  neutral: number;
  dominant: string;
}

export interface SummaryTimelineItem {
  timestamp: number;
  duration: number;
  content: string;
  keyframe?: string;
}

export interface SentimentAnalysisResult {
  data: SentimentData[];
  peaks: number[];
}

export interface Task {
  id: string;
  status: TaskStatus;
  progress: TaskProgress;
  file?: any;
  result?: string;
  sentiment?: SentimentAnalysisResult;
  timeline?: SummaryTimelineItem[];
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}