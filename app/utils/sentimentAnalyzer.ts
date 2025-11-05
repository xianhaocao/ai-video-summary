import { OpenAI } from 'openai';
import { SentimentData, SentimentAnalysisResult } from '../types/task';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 情感分析配置
const SENTIMENT_CATEGORIES = ['joy', 'anger', 'sadness', 'fear', 'surprise', 'neutral'];

// 分析文本情感
async function analyzeTextSentiment(text: string): Promise<Record<string, number>> {
  const response = await openai.chat.completions.create({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'system',
        content: `Analyze the sentiment of the following text and return a JSON object with scores for each emotion category. Each score should be a number between 0 and 1.

Categories: ${SENTIMENT_CATEGORIES.join(', ')}

Return only the JSON object, no additional text.`,
      },
      {
        role: 'user',
        content: text,
      },
    ],
    response_format: { type: 'json_object' },
  });

  const sentimentScores = JSON.parse(response.choices[0].message.content || '{}');
  return sentimentScores;
}

// 检测情感高潮点
function detectSentimentPeaks(data: SentimentData[]): number[] {
  const peaks: number[] = [];
  const threshold = 0.7; // 情感强度阈值

  for (let i = 1; i < data.length - 1; i++) {
    const current = data[i];
    const prev = data[i - 1];
    const next = data[i + 1];

    // 检查当前是否为局部最大值
    const isPeak = Object.values(current)
      .filter((value, index) => index > 0 && index < 7) // 排除timestamp和dominant
      .some(score => score > threshold && score > Object.values(prev)[index] && score > Object.values(next)[index]);

    if (isPeak) {
      peaks.push(current.timestamp);
    }
  }

  return peaks;
}

// 生成情感趋势数据
export async function generateSentimentTrend(transcription: string, videoDuration: number): Promise<SentimentAnalysisResult> {
  // 将转录文本分割成时间段
  const segments = transcription.split(/\n\s*\n/).filter(segment => segment.trim());
  const segmentDuration = videoDuration / segments.length;

  const sentimentData: SentimentData[] = [];

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i].trim();
    if (!segment) continue;

    const timestamp = i * segmentDuration;
    const scores = await analyzeTextSentiment(segment);

    // 确保所有情感类别都有值
    const normalizedScores = SENTIMENT_CATEGORIES.reduce((acc, category) => {
      acc[category] = scores[category] || 0;
      return acc;
    }, {} as Record<string, number>);

    // 确定主导情感
    const dominant = Object.entries(normalizedScores)
      .sort(([, a], [, b]) => b - a)
      [0][0];

    const sentimentItem: SentimentData = {
      timestamp,
      ...normalizedScores,
      dominant,
    };

    sentimentData.push(sentimentItem);
  }

  // 检测情感高潮点
  const peaks = detectSentimentPeaks(sentimentData);

  return {
    data: sentimentData,
    peaks,
  };
}

// 多维度情感分析
export async function analyzeSentimentDimensions(text: string): Promise<Record<string, number>> {
  return analyzeTextSentiment(text);
}