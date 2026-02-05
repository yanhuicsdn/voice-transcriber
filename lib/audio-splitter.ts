import ffmpeg from 'fluent-ffmpeg';
import { writeFile, unlink, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const SEGMENT_DURATION = 300; // 5分钟（秒）
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

export interface AudioSegment {
  path: string;
  index: number;
}

/**
 * 检查文件是否需要切分
 */
export function needsSplitting(fileSize: number): boolean {
  return fileSize > MAX_FILE_SIZE;
}

/**
 * 使用 ffmpeg 切分音频文件
 * @param fileBuffer 音频文件的 Buffer
 * @param mimeType 文件的 MIME 类型
 * @returns 切分后的音频片段路径数组
 */
export async function splitAudioFile(
  fileBuffer: Buffer,
  mimeType: string
): Promise<AudioSegment[]> {
  // 确定输出格式
  const format = getAudioFormat(mimeType);

  // 创建临时目录
  const tempDir = join(tmpdir(), `audio-split-${Date.now()}`);
  if (!existsSync(tempDir)) {
    await mkdir(tempDir, { recursive: true });
  }

  // 保存原始文件
  const inputPath = join(tempDir, `input${format}`);
  await writeFile(inputPath, fileBuffer);

  return new Promise((resolve, reject) => {
    const segments: AudioSegment[] = [];

    ffmpeg(inputPath)
      .outputOptions([
        '-f', 'segment',
        '-segment_time', SEGMENT_DURATION.toString(),
        '-segment_format', format.startsWith('.') ? format.slice(1) : 'wav',
        '-c', 'copy',
        '-reset_timestamps', '1'
      ])
      .output(join(tempDir, `segment_%03d${format}`))
      .on('end', () => {
        // 清理输入文件
        unlink(inputPath).catch(() => {});
        resolve(segments);
      })
      .on('error', (err) => {
        // 清理所有文件
        cleanup(segments.map(s => s.path));
        unlink(inputPath).catch(() => {});
        reject(err);
      })
      .on('progress', (progress) => {
        // 可以在这里添加进度日志
      })
      .run();
  });
}

/**
 * 清理临时文件
 */
export async function cleanup(files: string[]): Promise<void> {
  await Promise.allSettled(
    files.map(file => unlink(file).catch(() => {}))
  );
}

/**
 * 根据 MIME 类型获取音频格式
 */
function getAudioFormat(mimeType: string): string {
  const formatMap: Record<string, string> = {
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/wave': '.wav',
    'audio/x-wav': '.wav',
    'audio/ogg': '.ogg',
    'audio/m4a': '.m4a',
    'audio/aac': '.aac',
    'audio/flac': '.flac',
    'audio/webm': '.webm',
  };

  return formatMap[mimeType] || '.wav';
}

/**
 * 读取音频文件时长（秒）
 */
export async function getAudioDuration(
  fileBuffer: Buffer,
  mimeType: string
): Promise<number> {
  const format = getAudioFormat(mimeType);
  const inputPath = join(tmpdir(), `duration-check${Date.now()}${format}`);

  try {
    await writeFile(inputPath, fileBuffer);

    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(inputPath, (err, metadata) => {
        unlink(inputPath).catch(() => {});

        if (err) {
          reject(err);
          return;
        }

        const duration = metadata.format.duration || 0;
        resolve(duration);
      });
    });
  } catch (error) {
    unlink(inputPath).catch(() => {});
    throw error;
  }
}
