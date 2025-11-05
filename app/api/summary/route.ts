import { NextResponse } from 'next/server';
import { createTask, getTask, getTasks, updateTaskStatus, updateTaskProgress, updateTaskFull, updateTaskError } from '../../utils/taskManager';
import { videoQueue } from '../../utils/queue';


export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 创建任务ID
    const taskId = crypto.randomUUID();

    // 读取文件内容到Buffer
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileData = {
      name: file.name,
      type: file.type,
      buffer: buffer.toString('base64'),
      size: file.size
    };

    // 创建任务并保存文件数据
    createTask(taskId);
    updateTaskFull(taskId, { file: fileData });

    // 将任务添加到队列
    await videoQueue.add({ file: fileData, taskId });

    // 返回任务ID供客户端查询状态
    return NextResponse.json({ taskId });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}

// 查询任务状态或获取所有任务
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get('taskId');

  if (taskId) {
    const task = getTask(taskId as string);
    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }
    return NextResponse.json({ task });
  } else {
    // 返回所有任务
    const tasks = getTasks();
    return NextResponse.json({ tasks });
  }
}

// 手动重试任务或设置任务优先级
export async function PATCH(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get('taskId');
    const priority = searchParams.get('priority');

    if (!taskId) {
      return NextResponse.json({ error: 'No taskId provided' }, { status: 400 });
    }

    const task = getTask(taskId as string);
    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    // 如果提供了priority参数，则设置任务优先级
    if (priority) {
      const priorityValue = parseInt(priority, 10);
      if (isNaN(priorityValue) || priorityValue < 1 || priorityValue > 10) {
        return NextResponse.json({ error: 'Priority must be between 1 and 10' }, { status: 400 });
      }

      // 更新任务优先级
      const jobs = await videoQueue.getJobs(['waiting', 'active', 'delayed']);
      const job = jobs.find(j => j.data.taskId === taskId);
      if (job) {
        await job.updatePriority(priorityValue);
      }

      return NextResponse.json({ success: true, message: 'Task priority updated successfully' });
    } 
    // 否则，重试任务
    else {
      if (!task.file) {
        return NextResponse.json({ error: 'Task file data not found' }, { status: 400 });
      }

      // 更新任务状态为pending并清除错误
      updateTaskStatus(taskId as string, 'pending');
      updateTaskProgress(taskId as string, { step: 'uploading', percentage: 0 });
      updateTaskFull(taskId as string, { error: undefined });

      // 将任务重新添加到队列
      await videoQueue.add({ file: task.file, taskId: taskId as string });

      return NextResponse.json({ success: true, message: 'Task retried successfully' });
    }
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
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