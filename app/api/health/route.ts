import { NextResponse } from "next/server";

const API_BASE_URL = "https://gpu-pod695f21981228d81fa9e89bc7-8080.web.gpu.csdn.net";

export async function GET() {
  try {
    const response = await fetch(`${API_BASE_URL}/health-check`);

    if (!response.ok) {
      return NextResponse.json(
        { status: "error", message: "健康检查失败" },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json({
      status: "ok",
      api: data,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: "无法连接到API服务",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
