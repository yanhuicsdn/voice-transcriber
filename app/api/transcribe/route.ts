import { NextRequest, NextResponse } from "next/server";

const API_BASE_URL = "https://gpu-pod695f21981228d81fa9e89bc7-8080.web.gpu.csdn.net";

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

    // 将音频文件转换为 base64 data URI
    const bytes = await audioFile.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const base64Audio = buffer.toString("base64");
    const mimeType = audioFile.type || "audio/wav";
    const audioUri = `data:${mimeType};base64,${base64Audio}`;

    // 调用 ASR API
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
      console.error("API Error:", errorText);
      return NextResponse.json(
        { error: "API调用失败", details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();

    // 如果状态是 processing，需要轮询等待结果
    if (data.status === "processing" || data.status === "starting") {
      // 轮询等待结果
      const maxAttempts = 60; // 最多等待60秒
      const pollInterval = 1000; // 每秒轮询一次

      for (let i = 0; i < maxAttempts; i++) {
        await new Promise(resolve => setTimeout(resolve, pollInterval));

        const pollResponse = await fetch(
          `${API_BASE_URL}/predictions/${data.id}`,
          {
            method: "GET",
          }
        );

        if (!pollResponse.ok) {
          break;
        }

        const pollData = await pollResponse.json();

        if (pollData.status === "succeeded") {
          return NextResponse.json({
            success: true,
            text: pollData.output || "",
            status: pollData.status,
          });
        }

        if (pollData.status === "failed" || pollData.status === "canceled") {
          return NextResponse.json(
            {
              error: "转录失败",
              details: pollData.error || "未知错误",
              status: pollData.status,
            },
            { status: 500 }
          );
        }
      }

      // 超时
      return NextResponse.json(
        { error: "请求超时", predictionId: data.id },
        { status: 408 }
      );
    }

    if (data.status === "succeeded") {
      return NextResponse.json({
        success: true,
        text: data.output || "",
        status: data.status,
      });
    }

    return NextResponse.json(
      {
        error: "转录失败",
        details: data.error || "未知错误",
        status: data.status,
      },
      { status: 500 }
    );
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
