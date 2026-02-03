"use client";

import { useState, useRef, useEffect } from "react";

interface AudioRecorderProps {
  onTranscript: (text: string) => void;
  onTranscribing: (isTranscribing: boolean) => void;
}

export default function AudioRecorder({ onTranscript, onTranscribing }: AudioRecorderProps) {
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<string>("");
  const [language, setLanguage] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const processFile = (file: File) => {
    setError("");

    const validTypes = [
      "audio/*",
      "audio/mpeg",
      "audio/mp3",
      "audio/wav",
      "audio/wave",
      "audio/ogg",
      "audio/m4a",
      "audio/aac",
      "audio/flac",
      "audio/x-m4a",
      "audio/webm",
    ];

    const isAudio = file.type.startsWith("audio/") || validTypes.some(type => file.type.includes(type));

    if (!isAudio) {
      setError("请上传音频文件（支持 MP3、WAV、OGG、M4A、AAC、FLAC、WebM 等格式）");
      return;
    }

    const maxSize = 100 * 1024 * 1024;
    if (file.size > maxSize) {
      setError("文件大小不能超过100MB");
      return;
    }

    setAudioBlob(file);
    setFileName(file.name);

    const url = URL.createObjectURL(file);
    setAudioUrl(url);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const transcribeAudio = async () => {
    if (!audioBlob) {
      setError("没有音频可转录");
      return;
    }

    setIsTranscribing(true);
    onTranscribing(true);
    setError("");

    try {
      const formData = new FormData();
      const fileExt = fileName.split(".").pop() || "webm";
      formData.append("audio", audioBlob, `audio.${fileExt}`);
      formData.append("language", language);

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "转录失败");
      }

      if (data.success) {
        onTranscript(data.text || "");
      } else {
        setError("转录失败: " + (data.error || "未知错误"));
      }
    } catch (err) {
      setError(
        "转录出错: " + (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setIsTranscribing(false);
      onTranscribing(false);
    }
  };

  const resetRecording = () => {
    setAudioBlob(null);
    setAudioUrl("");
    setFileName("");
    setError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="glass-card p-8">
      {/* Language Selector */}
      <div className="mb-8">
        <label className="block text-sm font-semibold text-slate-700 mb-3">
          语言选择
        </label>
        <div className="relative">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="input-field appearance-none cursor-pointer focus-ring"
            disabled={isTranscribing}
          >
            <option value="">自动检测</option>
            <option value="Chinese">中文</option>
            <option value="English">英语</option>
            <option value="Japanese">日语</option>
            <option value="Korean">韩语</option>
          </select>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
            <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
      </div>

      {/* File Upload Zone */}
      <div className="mb-8">
        <label className="block text-sm font-semibold text-slate-700 mb-3">
          上传音频文件
        </label>
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !isTranscribing && fileInputRef.current?.click()}
          className={`upload-zone ${isDragging ? "dragging" : ""} ${
            isTranscribing ? "opacity-50 cursor-not-allowed" : ""
          }`}
        >
          <svg
            className="w-16 h-16 mx-auto mb-4 text-slate-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <p className="text-lg font-semibold text-slate-700 mb-1">
            {isDragging ? "松开以上传音频文件" : "拖拽音频文件到这里"}
          </p>
          <p className="text-slate-500 mb-2">或者点击选择文件</p>
          <p className="text-xs text-slate-400">
            支持 MP3、WAV、OGG、M4A、AAC、FLAC、WebM 等格式，最大 100MB
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
          onChange={handleFileSelect}
          className="hidden"
          disabled={isTranscribing}
        />
      </div>

      {/* Audio Player & Actions */}
      {audioUrl && (
        <div className="audio-player-container">
          {/* File Name */}
          <div className="flex items-center gap-2 mb-4">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{fileName}</p>
              <p className="text-xs text-slate-500">音频文件已就绪</p>
            </div>
          </div>

          {/* Audio Element */}
          <audio ref={audioRef} src={audioUrl} controls className="w-full mb-4" />

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={transcribeAudio}
              disabled={isTranscribing}
              className="btn-primary flex-1 focus-ring"
            >
              {isTranscribing ? (
                <>
                  <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  转录中...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  开始转录
                </>
              )}
            </button>

            <button
              onClick={resetRecording}
              disabled={isTranscribing}
              className="btn-secondary focus-ring"
              aria-label="重新选择文件"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span className="sr-only">重新选择</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-xl flex gap-3 animate-in slide-in-from-top-2 duration-200">
          <svg className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
          <div className="flex-1">
            <p className="font-semibold text-red-900">错误</p>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
          <button
            onClick={() => setError("")}
            className="text-red-500 hover:text-red-700 transition-colors"
            aria-label="关闭错误提示"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      )}

      {/* Helper Text */}
      {!audioUrl && !error && (
        <div className="mt-6 p-4 bg-blue-50 border border-blue-100 rounded-xl">
          <div className="flex gap-3">
            <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
            <div className="flex-1">
              <p className="text-sm font-semibold text-blue-900 mb-1">如何使用</p>
              <p className="text-sm text-blue-700">
                上传您的音频文件，AI 将自动识别并转换为文字。支持中文、英语、日语、韩语等多种语言。
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
