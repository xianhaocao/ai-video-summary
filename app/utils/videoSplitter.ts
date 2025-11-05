import { spawn } from 'child_process';
import path from 'path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';

// 获取视频时长
export const getVideoDuration = async (videoPath: string): Promise<number> => {
  return new Promise((resolve, reject) => {
    if (!ffmpeg) {
      reject(new Error('FFmpeg binary not found'));
      return;
    }

    const args = [
      '-i', videoPath,
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'csv=p=0',
    ];

    const ffmpegProcess = spawn(ffmpeg, args);
    let durationOutput = '';

    ffmpegProcess.stdout.on('data', (data) => {
      durationOutput += data.toString();
    });

    ffmpegProcess.stderr.on('data', (data) => {
      // 忽略错误输出
    });

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        const duration = parseFloat(durationOutput.trim());
        resolve(duration);
      } else {
        reject(new Error(`FFmpeg exited with code ${code}`));
      }
    });
  });
};

// 按时间分段视频
export const splitVideoByTime = async (videoPath: string, segmentDuration: number = 3600): Promise<string[]> => {
  const segments: string[] = [];
  const duration = await getVideoDuration(videoPath);
  const numSegments = Math.ceil(duration / segmentDuration);
  const videoDir = path.dirname(videoPath);
  const videoName = path.basename(videoPath, path.extname(videoPath));

  for (let i = 0; i < numSegments; i++) {
    const startTime = i * segmentDuration;
    const segmentPath = path.join(videoDir, `${videoName}_segment_${i + 1}.mp4`);
    
    await new Promise((resolve, reject) => {
      const args = [
        '-i', videoPath,
        '-ss', startTime.toString(),
        '-t', segmentDuration.toString(),
        '-c', 'copy',
        segmentPath,
      ];

      const ffmpegProcess = spawn(ffmpeg, args);

      ffmpegProcess.on('close', (code) => {
        if (code === 0) {
          segments.push(segmentPath);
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

  return segments;
};

// 从视频片段提取音频
export const extractAudioFromSegment = async (segmentPath: string): Promise<string> => {
  const audioPath = segmentPath.replace(path.extname(segmentPath), '.mp3');
  
  return new Promise((resolve, reject) => {
    const args = [
      '-i', segmentPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-q:a', '2',
      audioPath,
    ];

    const ffmpegProcess = spawn(ffmpeg, args);

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        resolve(audioPath);
      } else {
        reject(new Error(`FFmpeg exited with code ${code}`));
      }
    });

    ffmpegProcess.on('error', (error) => {
      reject(error);
    });
  });
};