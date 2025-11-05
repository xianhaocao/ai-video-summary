'use client';

import { useState, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Task, TaskProgress, SentimentAnalysisResult, SentimentData, SummaryTimelineItem } from './types/task';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<string | null>(null);
  const [taskProgress, setTaskProgress] = useState<{ step: string; percentage: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentiment, setSentiment] = useState<SentimentAnalysisResult | null>(null);
  const [timeline, setTimeline] = useState<SummaryTimelineItem[] | null>(null);
  const [currentVideoTime, setCurrentVideoTime] = useState<number>(0);
  const [hoveredItem, setHoveredItem] = useState<any | null>(null);

  const { getRootProps, getInputProps } = useDropzone({
    accept: { 'video/*': [] },
    maxFiles: 1,
    onDrop: (acceptedFiles) => {
      setFile(acceptedFiles[0]);
    },
  });

  const handleUpload = async () => {
    if (!file) return;

    setLoading(true);
    setSummary(null);
    setTaskId(null);
    setTaskStatus(null);
    setTaskProgress(null);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/summary', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to generate summary');
      }

      const data = await response.json();
      setTaskId(data.taskId);
    } catch (error) {
      console.error('Error:', error);
      setError('An error occurred while starting the summary generation.');
      setLoading(false);
    }
  };

  // 轮询任务状态
  useEffect(() => {
    if (!taskId) return;

    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/summary?taskId=${taskId}`);
        if (!response.ok) {
          throw new Error('Failed to get task status');
        }

        const data = await response.json();
        const { task } = data;

        setTaskStatus(task.status);
        setTaskProgress(task.progress);

        if (task.status === 'completed') {
          setSummary(task.result);
          setSentiment(task.sentiment);
          setTimeline(task.timeline);
          setLoading(false);
          clearInterval(interval);
        } else if (task.status === 'failed') {
          setError(task.error || 'An error occurred while generating the summary.');
          setLoading(false);
          clearInterval(interval);
        }
      } catch (error) {
        console.error('Error polling task status:', error);
        setError('An error occurred while checking the task status.');
        setLoading(false);
        clearInterval(interval);
      }
    }, 1000); // 每秒轮询一次

    return () => clearInterval(interval);
  }, [taskId]);

  // 进度条组件
  const ProgressBar = () => {
    if (!taskProgress) return null;

    const stepNames = {
      uploading: 'Uploading Video',
      extracting_audio: 'Extracting Audio',
      transcribing: 'Transcribing Audio',
      generating_summary: 'Generating Summary',
      merging_summaries: 'Merging Summaries',
      processing: 'Processing Video',
      analyzing_sentiment: 'Analyzing Sentiment',
      generating_timeline: 'Generating Timeline',
    };

    return (
      <div className="mt-8 p-6 bg-gray-50 rounded-lg">
        <h2 className="text-xl font-semibold mb-3 text-gray-800">Progress</h2>
        <div className="mb-2 flex justify-between">
          <span className="text-sm font-medium text-gray-700">{stepNames[taskProgress.step as keyof typeof stepNames]}</span>
          <span className="text-sm font-medium text-gray-700">{taskProgress.percentage}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div
            className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${taskProgress.percentage}%` }}
          ></div>
        </div>
      </div>
    );
  };

  // 情感趋势图表组件
  const SentimentChart = () => {
    if (!sentiment?.data || sentiment.data.length === 0) return null;

    const categories = ['joy', 'anger', 'sadness', 'fear', 'surprise', 'neutral'];
    const colors = ['#10b981', '#ef4444', '#3b82f6', '#8b5cf6', '#f59e0b', '#6b7280'];

    // 计算图表高度和宽度
    const chartHeight = 300;
    const chartWidth = 800;
    const padding = 20;

    // 找到最大值用于缩放
    const maxValue = Math.max(...sentiment.data.flatMap((item: SentimentData) => 
      categories.map(category => item[category as keyof SentimentData] as number)
    ));

    // 生成路径数据
    const generatePath = (category: string) => {
      const points = sentiment.data.map((item: SentimentData, index: number) => {
        const x = (index / (sentiment.data.length - 1)) * (parseInt(chartWidth) - 2 * padding);
        const y = chartHeight - padding - ((item[category as keyof typeof item] as number / maxValue) * (chartHeight - 2 * padding));
        return `${x + padding},${y}`;
      });
      return `M ${points.join(' L ')}`;
    };

    return (
      <div className="mt-8 p-6 bg-gray-50 rounded-lg">
        <h2 className="text-xl font-semibold mb-3 text-gray-800">Sentiment Trend</h2>
        <div className="relative">
          <svg width={chartWidth} height={chartHeight} className="w-full">
            {/* 网格线 */}
            <g opacity="0.2">
              {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
                <line
                  key={tick}
                  x1={padding}
                  y1={padding + tick * (chartHeight - 2 * padding)}
                  x2="100%"
                  y2={padding + tick * (chartHeight - 2 * padding)}
                  stroke="#6b7280"
                  strokeWidth="1"
                />
              ))}
            </g>

            {/* 情感曲线 */}
            {categories.map((category, index) => (
              <path
                key={category}
                d={generatePath(category)}
                fill="none"
                stroke={colors[index]}
                strokeWidth="2"
                strokeLinecap="round"
              />
            ))}

            {/* 情感高潮点 */}
            {sentiment.peaks.map((peakTime: number, index: number) => {
              const peakIndex = sentiment.data.findIndex((item: SentimentData) => Math.abs(item.timestamp - peakTime) < 1);
              if (peakIndex === -1) return null;
              const x = (peakIndex / (sentiment.data.length - 1)) * (parseInt(chartWidth) - 2 * padding) + padding;
              return (
                <circle
                  key={index}
                  cx={x}
                  cy={chartHeight - padding}
                  r="4"
                  fill="#ef4444"
                  stroke="white"
                  strokeWidth="2"
                />
              );
            })}

            {/* 图例 */}
            <g transform={`translate(${padding}, ${chartHeight - 60})`}>
              {categories.map((category, index) => (
                <g key={category} transform={`translate(0, ${index * 20})`}>
                  <rect x="0" y="0" width="12" height="12" fill={colors[index]} />
                  <text x="20" y="10" fill="#374151" fontSize="12" fontWeight="500">
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </text>
                </g>
              ))}
            </g>
          </svg>
        </div>
      </div>
    );
  };

  // 交互式时间轴组件
  const InteractiveTimeline = () => {
    if (!timeline || timeline.length === 0) return null;

    const formatTime = (seconds: number) => {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    return (
      <div className="mt-8 p-6 bg-gray-50 rounded-lg">
        <h2 className="text-xl font-semibold mb-3 text-gray-800">Summary Timeline</h2>
        <div className="relative">
          {/* 时间轴线 */}
          <div className="absolute left-4 top-0 bottom-0 w-1 bg-blue-500" />
          
          {/* 时间轴项 */}
          <div className="space-y-6">
            {timeline.map((item: SummaryTimelineItem, index: number) => (
              <div key={index} className="relative pl-12">
                {/* 时间点标记 */}
                <div className="absolute left-0 top-0 w-8 h-8 bg-blue-500 rounded-full border-4 border-white cursor-pointer hover:bg-blue-600 transition-colors" 
                     onClick={() => setCurrentVideoTime(item.timestamp)}>
                  <div className="w-full h-full rounded-full flex items-center justify-center text-white text-xs font-bold">
                    {index + 1}
                  </div>
                </div>
                
                {/* 内容卡片 */}
                <div 
                  className="bg-white rounded-lg shadow-md p-4 hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => setCurrentVideoTime(item.timestamp)}
                  onMouseEnter={() => setHoveredItem(item)}
                  onMouseLeave={() => setHoveredItem(null)}
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-sm font-semibold text-blue-600">{formatTime(item.timestamp)}</span>
                    <span className="text-xs text-gray-500">{Math.round(item.duration)}s</span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">{item.content}</p>
                  
                  {/* 关键帧预览 */}
                  {item.keyframe && (
                    <div className="mt-3 h-24 bg-gray-100 rounded overflow-hidden">
                      <img src={item.keyframe} alt="Keyframe" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // 视频预览组件
  const VideoPreview = () => {
    if (!file) return null;

    const videoUrl = URL.createObjectURL(file);
    const videoRef = React.useRef<HTMLVideoElement>(null);

    // 设置视频当前时间
    React.useEffect(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = currentVideoTime;
      }
    }, [currentVideoTime]);

    return (
      <div className="mt-8 p-6 bg-gray-50 rounded-lg">
        <h2 className="text-xl font-semibold mb-3 text-gray-800">Video Preview</h2>
        <div className="relative">
          <video 
            ref={videoRef}
            src={videoUrl} 
            className="w-full rounded-lg" 
            controls 
            onTimeUpdate={(e) => setCurrentVideoTime((e.target as HTMLVideoElement).currentTime)}
          />
        </div>
      </div>
    );
  };

  // 导出摘要按钮
  const ExportSummary = () => {
    if (!timeline || timeline.length === 0) return null;

    const formatTime = (seconds: number) => {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const exportText = timeline.map(item => `${formatTime(item.timestamp)} - ${item.content}`).join('\n');

    const handleExport = () => {
      const blob = new Blob([exportText], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'video-summary.txt';
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="mt-4 flex justify-end">
        <button
          onClick={handleExport}
          className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
        >
          Export Summary with Timestamps
        </button>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 font-sans">
      <main className="w-full max-w-4xl p-8 bg-white rounded-lg shadow-md">
        <h1 className="text-3xl font-bold text-center mb-8 text-gray-800">AI Video Summary Generator</h1>

        <div className="mb-8">
          <div
            {...getRootProps()}
            className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center cursor-pointer hover:border-blue-500 transition-colors"
          >
            <input {...getInputProps()} />
            {file ? (
              <div className="text-center">
                <p className="text-lg font-medium text-gray-700">Selected file:</p>
                <p className="text-sm text-gray-500">{file.name}</p>
              </div>
            ) : (
              <div>
                <p className="text-lg font-medium text-gray-700">Drag & drop a video file here</p>
                <p className="text-sm text-gray-500 mt-2">or click to select a file</p>
              </div>
            )}
          </div>

          {file && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={handleUpload}
                disabled={loading}
                className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:bg-gray-400"
              >
                {loading ? 'Generating Summary...' : 'Generate Summary'}
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-8 p-6 bg-red-50 rounded-lg">
            <h2 className="text-xl font-semibold mb-3 text-red-800">Error</h2>
            <p className="text-red-700 leading-relaxed">{error}</p>
          </div>
        )}

        <ProgressBar />

        {summary && (
          <div className="mt-8 p-6 bg-gray-50 rounded-lg">
            <h2 className="text-xl font-semibold mb-3 text-gray-800">Summary:</h2>
            <p className="text-gray-700 leading-relaxed">{summary}</p>
            <ExportSummary />
          </div>
        )}

        <VideoPreview />
        <SentimentChart />
        <InteractiveTimeline />
      </main>
    </div>
  );
}
