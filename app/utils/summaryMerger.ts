import { OpenAI } from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 合并多个摘要为完整摘要
export const mergeSummaries = async (summaries: string[]): Promise<string> => {
  if (summaries.length === 1) {
    return summaries[0];
  }

  // 将摘要按顺序连接
  const combinedSummaries = summaries.map((summary, index) => `Segment ${index + 1}: ${summary}`).join('\n\n');

  // 调用LLM合并摘要
  const response = await openai.chat.completions.create({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'system',
        content: `You are an expert at merging summaries. Please combine the following segment summaries into a single coherent summary. Ensure that:
1. All key information is retained
2. The flow is logical and chronological
3. There is no redundant information
4. The summary is concise but comprehensive`,
      },
      {
        role: 'user',
        content: combinedSummaries,
      },
    ],
  });

  return response.choices[0].message.content || '';
};

// 并行处理多个任务
export const parallelProcess = async <T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  concurrency: number = 5
): Promise<R[]> => {
  const results: R[] = [];
  const running: Promise<void>[] = [];

  for (const item of items) {
    const p = processor(item).then((result) => {
      results.push(result);
      // 移除已完成的任务
      const index = running.indexOf(p);
      if (index > -1) {
        running.splice(index, 1);
      }
    });

    running.push(p);

    // 控制并发数
    if (running.length >= concurrency) {
      await Promise.race(running);
    }
  }

  // 等待所有任务完成
  await Promise.all(running);
  return results;
};