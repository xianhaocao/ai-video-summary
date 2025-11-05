import { NextResponse } from 'next/server';
import { writeFile, mkdir, readFile, unlink } from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { OpenAI } from 'openai';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { createTask, getTask, updateTaskProgress, updateTaskResult, updateTaskError, updateTaskFull } from '../../utils/taskManager';
import { splitVideoByTime, extractAudioFromSegment, getVideoDuration } from '../../utils/videoSplitter';
import { mergeSummaries, parallelProcess } from '../../utils/summaryMerger';
import { generateSentimentTrend } from '../../utils/sentimentAnalyzer';
import { generateSummaryTimeline, extractKeyframes } from '../../utils/timelineGenerator';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 创建任务ID
    const taskId = crypto.randomUUID();
    createTask(taskId);

    // 异步处理视频
    processVideo(file, taskId);

    // 返回任务ID供客户端查询状态
    return NextResponse.json({ taskId });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}

// 查询任务状态
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get('taskId');

  if (!taskId) {
    return NextResponse.json({ error: 'No taskId provided' }, { status: 400 });
  }

  const task = getTask(taskId as string);
  if (!task) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  return NextResponse.json({ task });
}

async function processVideo(file: File, taskId: string) {
  try {
    // 确保uploads目录存在
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadsDir, { recursive: true });

    // 保存上传的视频文件
    updateTaskProgress(taskId, { step: 'uploading', percentage: 10 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const videoPath = path.join(uploadsDir, `${taskId}_${file.name}`);
    await writeFile(videoPath, buffer);

    // 检查视频时长
    const duration = await getVideoDuration(videoPath);
    const isLongVideo = duration > 3600; // 超过1小时为长视频

    let transcription: string;

    if (isLongVideo) {
      // 长视频处理流程
      updateTaskProgress(taskId, { step: 'processing', percentage: 20 });
      
      // 分段视频
      const segments: string[] = await splitVideoByTime(videoPath, 3600); // 每小时一个片段
      
      // 并行提取音频和转录
      updateTaskProgress(taskId, { step: 'extracting_audio', percentage: 30 });
      const segmentTranscriptions: string[] = await parallelProcess(segments, async (segmentPath: string) => {
        // 提取音频
        const audioPath = await extractAudioFromSegment(segmentPath);
        // 转录音频
        const segmentTranscription = await transcribeAudio(audioPath);
        // 清理临时文件
        await unlink(segmentPath);
        await unlink(audioPath);
        return segmentTranscription;
      }, 3); // 并行处理3个片段

      // 合并转录文本
      transcription = segmentTranscriptions.join('\n\n');
    } else {
      // 短视频处理流程
      updateTaskProgress(taskId, { step: 'extracting_audio', percentage: 30 });
      const audioPath = path.join(process.cwd(), 'public', 'uploads', `${taskId}_${file.name}.mp3`);
      await extractAudio(videoPath, audioPath);

      updateTaskProgress(taskId, { step: 'transcribing', percentage: 50 });
      transcription = await transcribeAudio(audioPath);

      // 清理临时文件
      await unlink(audioPath);
    }

    // 生成最终摘要
    updateTaskProgress(taskId, { step: 'generating_summary', percentage: 70 });
    const summary = await generateSummary(transcription);

    // 分析情感趋势
    updateTaskProgress(taskId, { step: 'analyzing_sentiment', percentage: 80 });
    const sentiment = await generateSentimentTrend(transcription, duration);

    // 生成摘要时间轴
    updateTaskProgress(taskId, { step: 'generating_timeline', percentage: 90 });
    let timeline = await generateSummaryTimeline(transcription, duration);
    timeline = await extractKeyframes(videoPath, timeline);

    // 清理临时文件
    await unlink(videoPath);

    // 更新任务结果
    updateTaskProgress(taskId, { step: 'generating_timeline', percentage: 100 });
    updateTaskFull(taskId, { result: summary, sentiment, timeline });
  } catch (error) {
    console.error('Error processing video:', error);
    updateTaskError(taskId, (error as Error).message);
  }
}

async function extractAudio(videoPath: string, audioPath: string) {
  return new Promise((resolve, reject) => {
    const ffmpegPath = ffmpeg.path;
    if (!ffmpegPath) {
      reject(new Error('FFmpeg binary not found'));
      return;
    }
    const ffmpegProcess = spawn(ffmpegPath, [
      '-i', videoPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-q:a', '2',
      audioPath,
    ]);

    (ffmpegProcess as any).on('close', (code: number) => {
      if (code === 0) {
        resolve(true);
      } else {
        reject(new Error(`FFmpeg exited with code ${code}`));
      }
    });

    (ffmpegProcess as any).on('error', (error: Error) => {
      reject(error);
    });
  });
}

async function transcribeAudio(audioPath: string) {
  const buffer = await readFile(audioPath);
  const filename = path.basename(audioPath);
  
  // 使用 ReadStream 替代 Buffer 以避免类型错误
  const response = await openai.audio.transcriptions.create({
    file: createReadStream(audioPath),
    model: 'whisper-1',
  });

  return response.text;
}

async function generateSummary(text: string) {
  const response = await openai.chat.completions.create({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'system',
        content: 'Please summarize the following text in a concise and clear manner.',
      },
      {
        role: 'user',
        content: text,
      },
    ],
  });

  return response.choices[0].message.content || '';
}