import { OpenAI } from 'openai';
import { SummaryTimelineItem } from '../types/task';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 生成摘要时间轴
export async function generateSummaryTimeline(transcription: string, videoDuration: number): Promise<SummaryTimelineItem[]> {
  // 将转录文本分割成有意义的段落
  const segments = transcription.split(/\n\s*\n/).filter(segment => segment.trim());
  const segmentDuration = videoDuration / segments.length;

  const timelineItems: SummaryTimelineItem[] = [];

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i].trim();
    if (!segment) continue;

    // 为每个段落生成简洁摘要
    const summary = await generateSegmentSummary(segment);
    const timestamp = i * segmentDuration;

    timelineItems.push({
      timestamp,
      duration: segmentDuration,
      content: summary,
    });
  }

  return timelineItems;
}

// 生成段落摘要
async function generateSegmentSummary(text: string): Promise<string> {
  const response = await openai.chat.completions.create({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'system',
        content: 'Please summarize the following text in 1-2 sentences, keeping only the most important information.',
      },
      {
        role: 'user',
        content: text,
      },
    ],
  });

  return response.choices[0].message.content || '';
}

// 时间戳对齐算法
export function alignTimestamps(summary: string, transcription: string, videoDuration: number): SummaryTimelineItem[] {
  // 简单的基于关键词匹配的对齐算法
  // 实际应用中可以使用更复杂的自然语言处理技术
  const summarySentences = summary.split(/[.!?]+/).filter(sentence => sentence.trim());
  const transcriptionSegments = transcription.split(/\n\s*\n/).filter(segment => segment.trim());
  const segmentDuration = videoDuration / transcriptionSegments.length;

  const timeline: SummaryTimelineItem[] = [];

  summarySentences.forEach((sentence, index) => {
    // 找到与摘要句子最相关的转录片段
    const relevantSegmentIndex = Math.min(index, transcriptionSegments.length - 1);
    const timestamp = relevantSegmentIndex * segmentDuration;

    timeline.push({
      timestamp,
      duration: segmentDuration,
      content: sentence.trim(),
    });
  });

  return timeline;
}

// 提取关键帧
export async function extractKeyframes(videoPath: string, timeline: SummaryTimelineItem[]): Promise<SummaryTimelineItem[]> {
  // 在实际应用中，这里会使用FFmpeg提取关键帧
  // 目前返回模拟数据
  return timeline.map(item => ({
    ...item,
    keyframe: `/api/keyframes?timestamp=${item.timestamp}&videoId=test`,
  }));
}

// 格式化时间
export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

// 生成带时间戳的摘要文档
export function generateTimestampedSummary(timeline: SummaryTimelineItem[]): string {
  return timeline.map(item => {
    const time = formatTime(item.timestamp);
    return `${time} - ${item.content}`;
  }).join('\n');
}