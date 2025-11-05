'use client';

import { useState, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<string | null>(null);
  const [taskProgress, setTaskProgress] = useState<{ step: string; percentage: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          </div>
        )}
      </main>
    </div>
  );
}
