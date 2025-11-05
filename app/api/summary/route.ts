import { NextResponse } from 'next/server';
import { writeFile, open, mkdir, readFile } from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import { OpenAI } from 'openai';
import ffmpeg from '@ffmpeg-installer/ffmpeg';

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

    // 确保uploads目录存在
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    try {
      await mkdir(uploadsDir, { recursive: true });
    } catch (error) {
      // 目录已存在，忽略错误
    }

    // 保存上传的视频文件
    const buffer = Buffer.from(await file.arrayBuffer());
    const videoPath = path.join(uploadsDir, file.name);
    await writeFile(videoPath, buffer);

    // 提取音频
    const audioPath = path.join(process.cwd(), 'public', 'uploads', `${file.name}.mp3`);
    await extractAudio(videoPath, audioPath);

    // 转录音频
    const transcription = await transcribeAudio(audioPath);

    // 生成摘要
    const summary = await generateSummary(transcription);

    return NextResponse.json({ summary });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}

async function extractAudio(videoPath: string, audioPath: string) {
  return new Promise((resolve, reject) => {
    const ffmpegProcess = spawn(ffmpeg.path, [
      '-i', videoPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-q:a', '2',
      audioPath,
    ]);

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        reject(new Error(`FFmpeg exited with code ${code}`));
      }
    });

    ffmpegProcess.on('error', (error) => {
      reject(error);
    });
  });
}

async function transcribeAudio(audioPath: string) {
  const buffer = await readFile(audioPath);
  const filename = path.basename(audioPath);
  
  const response = await openai.audio.transcriptions.create({
    file: {
      value: buffer,
      options: {
        filename,
        contentType: 'audio/mpeg',
      },
    },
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

  return response.choices[0].message.content;
}