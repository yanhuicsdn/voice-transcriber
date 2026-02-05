import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";

const API_BASE_URL = "https://gpu-pod695f21981228d81fa9e89bc7-8080.web.gpu.csdn.net";

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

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
    const maxAttempts = 60;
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

    // 检查文件大小
    if (buffer.length <= MAX_FILE_SIZE) {
      // 小文件直接转录
      const text = await transcribeSegment(buffer, mimeType, language);
      return NextResponse.json({
        success: true,
        text: text,
      });
    }

    // 大文件切分处理
    console.log(`文件较大 (${(buffer.length / 1024 / 1024).toFixed(2)}MB)，需要切分处理...`);

    // 计算需要切分成多少段（每段约 20MB）
    const segmentSize = 20 * 1024 * 1024;
    const totalSegments = Math.ceil(buffer.length / segmentSize);
    const segmentLength = Math.floor(buffer.length / totalSegments);

    const transcripts: string[] = [];

    // 逐段处理
    for (let i = 0; i < totalSegments; i++) {
      const start = i * segmentLength;
      const end = i === totalSegments - 1 ? buffer.length : (i + 1) * segmentLength;
      const segmentBuffer = buffer.subarray(start, end);

      console.log(`处理第 ${i + 1}/${totalSegments} 段...`);

      try {
        const segmentText = await transcribeSegment(segmentBuffer, mimeType, language);
        transcripts.push(segmentText);
      } catch (error) {
        console.error(`第 ${i + 1} 段转录失败:`, error);
        transcripts.push(`[第 ${i + 1} 段转录失败: ${error instanceof Error ? error.message : String(error)}]`);
      }
    }

    // 合并所有转录结果
    const combinedText = transcripts.join("\n\n");

    return NextResponse.json({
      success: true,
      text: combinedText,
      segments: totalSegments,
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
