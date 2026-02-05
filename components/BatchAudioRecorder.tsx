"use client";

import { useState } from "react";
import JSZip from "jszip";

interface AudioFile {
  id: string;
  file: File;
  status: "pending" | "transcribing" | "completed" | "error";
  transcript: string;
  error?: string;
}

interface BatchAudioRecorderProps {
  onTranscript: (text: string) => void;
  onTranscribing: (isTranscribing: boolean) => void;
}

export default function BatchAudioRecorder({
  onTranscript,
  onTranscribing,
}: BatchAudioRecorderProps) {
  const [audioFiles, setAudioFiles] = useState<AudioFile[]>([]);
  const [language, setLanguage] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [globalTranscribing, setGlobalTranscribing] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [error, setError] = useState<string>("");
  const fileInputRef = useState<HTMLInputElement | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      processFiles(Array.from(files));
    }
  };

  const processFiles = (files: File[]) => {
    setError("");

    const validTypes = [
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

    const newFiles: AudioFile[] = [];

    for (const file of files) {
      const isAudio =
        file.type.startsWith("audio/") ||
        validTypes.some((type) => file.type.includes(type));

      if (!isAudio) {
        setError(`文件 "${file.name}" 不是有效的音频文件，已跳过`);
        continue;
      }

      const maxSize = 100 * 1024 * 1024;
      if (file.size > maxSize) {
        setError(`文件 "${file.name}" 超过100MB限制，已跳过`);
        continue;
      }

      newFiles.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        status: "pending",
        transcript: "",
      });
    }

    if (newFiles.length > 0) {
      setAudioFiles((prev) => [...prev, ...newFiles]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      processFiles(files);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const transcribeAudio = async (audioFile: AudioFile): Promise<void> => {
    setAudioFiles((prev) =>
      prev.map((af) =>
        af.id === audioFile.id
          ? { ...af, status: "transcribing" }
          : af
      )
    );

    try {
      const formData = new FormData();
      const fileExt = audioFile.file.name.split(".").pop() || "webm";
      formData.append("audio", audioFile.file, `audio.${fileExt}`);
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
        setAudioFiles((prev) =>
          prev.map((af) =>
            af.id === audioFile.id
              ? { ...af, status: "completed", transcript: data.text || "" }
              : af
          )
        );
        setCompletedCount((prev) => prev + 1);
      } else {
        throw new Error(data.error || "未知错误");
      }
    } catch (err) {
      setAudioFiles((prev) =>
        prev.map((af) =>
          af.id === audioFile.id
            ? {
                ...af,
                status: "error",
                error: err instanceof Error ? err.message : String(err),
              }
            : af
        )
      );
    }
  };

  const startBatchTranscription = async () => {
    if (audioFiles.length === 0) {
      setError("没有音频文件可转录");
      return;
    }

    setGlobalTranscribing(true);
    onTranscribing(true);
    setCompletedCount(0);
    setError("");

    const pendingFiles = audioFiles.filter((af) => af.status === "pending");

    for (const audioFile of pendingFiles) {
      await transcribeAudio(audioFile);
    }

    setGlobalTranscribing(false);
    onTranscribing(false);
  };

  const removeFile = (id: string) => {
    setAudioFiles((prev) => prev.filter((af) => af.id !== id));
  };

  const clearAll = () => {
    setAudioFiles([]);
    setCompletedCount(0);
    setError("");
  };

  const generateMarkdown = (audioFile: AudioFile): string => {
    const date = new Date().toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    return `# 音频转录结果

## 文件信息
- **文件名**: ${audioFile.file.name}
- **文件大小**: ${(audioFile.file.size / 1024 / 1024).toFixed(2)} MB
- **转录时间**: ${date}
- **识别语言**: ${language || "自动检测"}

---

## 转录内容

${audioFile.transcript || "无内容"}

---

*本文件由 AI 语音转录工具自动生成*
`;
  };

  const downloadSingleMarkdown = (audioFile: AudioFile) => {
    const markdown = generateMarkdown(audioFile);
    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${audioFile.file.name}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadAllAsZip = async () => {
    const completedFiles = audioFiles.filter((af) => af.status === "completed");

    if (completedFiles.length === 0) {
      setError("没有已完成的转录文件可下载");
      return;
    }

    const zip = new JSZip();
    const timestamp = new Date().toISOString().slice(0, 10);

    completedFiles.forEach((audioFile) => {
      const markdown = generateMarkdown(audioFile);
      zip.file(`${audioFile.file.name}.md`, markdown);
    });

    const content = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(content);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transcripts-${timestamp}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getStatusIcon = (status: AudioFile["status"]) => {
    switch (status) {
      case "pending":
        return (
          <div className="w-5 h-5 rounded-full border-2 border-slate-300 border-t-slate-500 animate-spin" />
        );
      case "transcribing":
        return (
          <div className="w-5 h-5 rounded-full border-2 border-blue-300 border-t-blue-600 animate-spin" />
        );
      case "completed":
        return (
          <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        );
      case "error":
        return (
          <div className="w-5 h-5 rounded-full bg-red-500 flex items-center justify-center">
            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        );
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
            disabled={globalTranscribing}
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

      {/* Batch Upload Zone */}
      <div className="mb-8">
        <label className="block text-sm font-semibold text-slate-700 mb-3">
          上传多个音频文件
        </label>
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() =>
            !globalTranscribing && fileInputRef[0]?.click()
          }
          className={`upload-zone ${isDragging ? "dragging" : ""} ${
            globalTranscribing ? "opacity-50 cursor-not-allowed" : ""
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
            {isDragging ? "松开以上传音频文件" : "拖拽多个音频文件到这里"}
          </p>
          <p className="text-slate-500 mb-2">或者点击选择多个文件</p>
          <p className="text-xs text-slate-400">
            支持 MP3、WAV、OGG、M4A、AAC、FLAC、WebM 等格式，单个文件最大 100MB
          </p>
        </div>

        <input
          ref={(el) => (fileInputRef[0] = el)}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
          multiple
          onChange={handleFileSelect}
          className="hidden"
          disabled={globalTranscribing}
        />
      </div>

      {/* File List */}
      {audioFiles.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-slate-900">
              文件列表 ({audioFiles.length})
            </h3>
            <div className="flex gap-2">
              <button
                onClick={clearAll}
                disabled={globalTranscribing}
                className="btn-secondary text-sm focus-ring"
              >
                清空列表
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {audioFiles.map((audioFile) => (
              <div
                key={audioFile.id}
                className="p-4 bg-white rounded-xl border border-slate-200 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-1">{getStatusIcon(audioFile.status)}</div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-slate-900 truncate">
                        {audioFile.file.name}
                      </p>
                      <button
                        onClick={() => removeFile(audioFile.id)}
                        disabled={globalTranscribing}
                        className="text-slate-400 hover:text-red-500 transition-colors disabled:opacity-50"
                        aria-label="移除文件"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-slate-500 mb-2">
                      <span>{(audioFile.file.size / 1024 / 1024).toFixed(2)} MB</span>
                      <span>
                        {audioFile.status === "pending" && "等待处理"}
                        {audioFile.status === "transcribing" && "转录中..."}
                        {audioFile.status === "completed" && "已完成"}
                        {audioFile.status === "error" && "转录失败"}
                      </span>
                    </div>

                    {audioFile.error && (
                      <p className="text-sm text-red-600 mb-2">{audioFile.error}</p>
                    )}

                    {audioFile.transcript && (
                      <div className="mt-3 p-3 bg-slate-50 rounded-lg">
                        <p className="text-sm text-slate-700 line-clamp-3">
                          {audioFile.transcript}
                        </p>
                      </div>
                    )}

                    {audioFile.status === "completed" && (
                      <button
                        onClick={() => downloadSingleMarkdown(audioFile)}
                        className="mt-3 text-sm text-blue-600 hover:text-blue-700 font-medium"
                      >
                        下载 Markdown 文件
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batch Actions */}
      {audioFiles.length > 0 && (
        <div className="space-y-4">
          {/* Progress */}
          {globalTranscribing && (
            <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-blue-300 border-t-blue-600 rounded-full animate-spin" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-blue-900">
                    正在转录... ({completedCount}/{audioFiles.length})
                  </p>
                  <p className="text-xs text-blue-700 mt-1">
                    已完成 {completedCount} 个文件，共 {audioFiles.length} 个文件
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={startBatchTranscription}
              disabled={globalTranscribing || audioFiles.length === 0}
              className="btn-primary flex-1 focus-ring"
            >
              {globalTranscribing ? (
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
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  开始批量转录
                </>
              )}
            </button>

            {completedCount > 0 && (
              <button
                onClick={downloadAllAsZip}
                disabled={globalTranscribing}
                className="btn-secondary focus-ring"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                打包下载
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-xl flex gap-3">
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Helper Text */}
      {audioFiles.length === 0 && !error && (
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
              <p className="text-sm font-semibold text-blue-900 mb-1">批量转录</p>
              <p className="text-sm text-blue-700">
                上传多个音频文件，AI 将自动批量转录并生成 Markdown 文件。完成后可一键打包下载所有文件。
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
