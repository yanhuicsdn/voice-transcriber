# 语音转录应用

基于 Next.js 和 Qwen3-ASR AI 模型的在线语音转录应用。

## 功能特性

- 🎙️ **实时录音**: 使用浏览器 MediaRecorder API 录制音频
- 📁 **文件上传**: 支持上传音频文件进行转录（拖拽或点击上传）
- 🌐 **多语言支持**: 支持中文、英语、日语、韩语等多种语言
- 🤖 **AI 转录**: 使用 Qwen3-ASR-1.7B 模型进行高质量语音识别
- 📋 **便捷操作**: 一键复制转录结果，支持重新录音或重新上传
- 💾 **音频回放**: 转录前可预览录制的音频或上传的文件

## 技术栈

- **框架**: Next.js 15 (App Router)
- **语言**: TypeScript
- **样式**: Tailwind CSS
- **AI 模型**: Qwen3-ASR-1.7B (CUDA)
- **API**: Cog 服务

## 快速开始

### 安装依赖

```bash
npm install
```

### 运行开发服务器

```bash
npm run dev
```

打开浏览器访问 [http://localhost:3000](http://localhost:3000)

### 构建生产版本

```bash
npm run build
npm start
```

## 使用方法

### 方式一：录音转录
1. 选择要转录的语言（可选，默认自动检测）
2. 点击"开始录音"按钮
3. 说话完成后点击"停止录音"
4. 点击"开始转录"按钮
5. 等待 AI 处理，转录结果将显示在下方

### 方式二：文件上传
1. 点击"上传文件"标签或直接拖拽音频文件到上传区域
2. 支持的格式：MP3、WAV、OGG、M4A、AAC、FLAC、WebM
3. 文件大小限制：最大 100MB
4. 预览音频后点击"开始转录"
5. 等待 AI 处理，转录结果将显示在下方

## API 配置

应用使用以下 ASR API 端点：

- **健康检查**: `GET /health-check`
- **语音转录**: `POST /predictions`

API 基础 URL 在 `/app/api/transcribe/route.ts` 中配置。

## 项目结构

```
voice-transcriber/
├── app/
│   ├── api/
│   │   ├── health/          # API健康检查
│   │   └── transcribe/      # 语音转录API
│   ├── globals.css          # 全局样式
│   ├── layout.tsx           # 根布局
│   └── page.tsx             # 主页面
├── components/
│   └── AudioRecorder.tsx    # 录音组件
└── lib/                     # 工具函数
```

## 注意事项

- 需要授予浏览器麦克风权限
- 音频文件大小限制取决于浏览器配置
- API 调用可能需要几秒钟时间
- 确保网络连接稳定

## 许可证

MIT
