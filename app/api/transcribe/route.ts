import { NextRequest, NextResponse } from "next/server";
import { needsSplitting, splitAudioByTime } from "@/lib/audio-splitter";

const API_BASE_URL = "https://gpu-pod695f21981228d81fa9e89bc7-8080.web.gpu.csdn.net";

/**
 * 转录单个音频片段
 */
async function transcribeSegment(
  audioBuffer: Buffer,
  mimeType: string,
  language: string
): Promise<string> {
  const base64Audio = audioBuffer.toString("base64");
  const audioUri = `data:${mimeType};base64,${base64Audio}`;

  const response = await fetch(`${API_BASE_URL}/predictions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: {
        audio: audioUri,
        language: language,
        return_timestamps: false,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API调用失败: ${errorText}`);
  }

  const data = await response.json();

  // 如果状态是 processing，需要轮询等待结果
  if (data.status === "processing" || data.status === "starting") {
    const maxAttempts = 120; // 最多等待2分钟
    const pollInterval = 1000;

    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, pollInterval));

      const pollResponse = await fetch(
        `${API_BASE_URL}/predictions/${data.id}`,
        { method: "GET" }
      );

      if (!pollResponse.ok) break;

      const pollData = await pollResponse.json();

      if (pollData.status === "succeeded") {
        return pollData.output || "";
      }

      if (pollData.status === "failed" || pollData.status === "canceled") {
        throw new Error(pollData.error || "转录失败");
      }
    }

    throw new Error("请求超时");
  }

  if (data.status === "succeeded") {
    return data.output || "";
  }

  throw new Error(data.error || "转录失败");
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get("audio") as File;
    const language = formData.get("language") as string || "";

    if (!audioFile) {
      return NextResponse.json(
        { error: "未找到音频文件" },
        { status: 400 }
      );
    }

    // 读取音频文件
    const bytes = await audioFile.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const mimeType = audioFile.type || "audio/wav";

    console.log(`收到文件: ${audioFile.name}, 大小: ${(buffer.length / 1024 / 1024).toFixed(2)}MB`);

    // 检查是否需要按时间切分
    const shouldSplit = await needsSplitting(buffer, mimeType);

    if (!shouldSplit) {
      // 小于10分钟的文件直接转录
      console.log("文件较小，直接处理...");
      const text = await transcribeSegment(buffer, mimeType, language);
      return NextResponse.json({
        success: true,
        text: text,
      });
    }

    // 大文件按时间切分处理
    console.log("文件时长超过10分钟，开始按时间切分...");

    const segments = await splitAudioByTime(buffer, mimeType);

    if (segments.length === 1 && segments[0].index === 0) {
      // 切分失败，直接处理原文件
      console.log("切分失败，尝试直接处理...");
      const text = await transcribeSegment(buffer, mimeType, language);
      return NextResponse.json({
        success: true,
        text: text,
      });
    }

    console.log(`成功切分为 ${segments.length} 段，开始逐段转录...`);

    const transcripts: string[] = [];

    // 逐段处理
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const startTime = Math.floor(segment.startTime / 60);
      const startSec = Math.floor(segment.startTime % 60);
      const endTime = Math.floor(segment.endTime / 60);
      const endSec = Math.floor(segment.endTime % 60);

      console.log(
        `处理第 ${i + 1}/${segments.length} 段 ` +
        `(${startTime}:${startSec.toString().padStart(2, '0')} - ${endTime}:${endSec.toString().padStart(2, '0')})...`
      );

      try {
        const segmentText = await transcribeSegment(segment.buffer, mimeType, language);
        transcripts.push(`[第 ${i + 1} 段: ${startTime}分${startSec}秒 - ${endTime}分${endSec}秒]\n${segmentText}`);
      } catch (error) {
        console.error(`第 ${i + 1} 段转录失败:`, error);
        transcripts.push(
          `[第 ${i + 1} 段: ${startTime}分${startSec}秒 - ${endTime}分${endSec}秒]\n` +
          `[转录失败: ${error instanceof Error ? error.message : String(error)}]`
        );
      }
    }

    // 合并所有转录结果
    const combinedText = transcripts.join("\n\n");

    console.log(`转录完成，共 ${segments.length} 段`);

    return NextResponse.json({
      success: true,
      text: combinedText,
      segments: segments.length,
    });
  } catch (error) {
    console.error("Transcription error:", error);
    return NextResponse.json(
      {
        error: "服务器错误",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
