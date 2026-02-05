import { writeFile, unlink, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const SEGMENT_DURATION = 300; // 5分钟（秒）
const MAX_DURATION = 600; // 10分钟，超过需要切分

export interface AudioSegment {
  buffer: Buffer;
  startTime: number;
  endTime: number;
  index: number;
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
 * 使用 ffprobe 获取音频时长（秒）
 */
export async function getAudioDuration(
  fileBuffer: Buffer,
  mimeType: string
): Promise<number> {
  const format = getAudioFormat(mimeType);
  const tempDir = join(tmpdir(), `audio-split-${Date.now()}`);

  if (!existsSync(tempDir)) {
    await mkdir(tempDir, { recursive: true });
  }

  const inputPath = join(tempDir, `input${format}`);

  try {
    await writeFile(inputPath, fileBuffer);

    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`
    );

    await unlink(inputPath);

    const duration = parseFloat(stdout.trim());
    return isNaN(duration) ? 0 : duration;
  } catch (error) {
    await unlink(inputPath).catch(() => {});
    console.error('获取音频时长失败:', error);
    // 如果获取失败，假设不需要切分
    return 0;
  }
}

/**
 * 检查文件是否需要切分
 */
export async function needsSplitting(
  fileBuffer: Buffer,
  mimeType: string
): Promise<boolean> {
  try {
    const duration = await getAudioDuration(fileBuffer, mimeType);
    return duration > MAX_DURATION;
  } catch {
    return false;
  }
}

/**
 * 使用 ffmpeg 按时间切分音频文件
 * @param fileBuffer 音频文件的 Buffer
 * @param mimeType 文件的 MIME 类型
 * @returns 切分后的音频片段数组
 */
export async function splitAudioByTime(
  fileBuffer: Buffer,
  mimeType: string
): Promise<AudioSegment[]> {
  const format = getAudioFormat(mimeType);
  const tempDir = join(tmpdir(), `audio-split-${Date.now()}`);

  if (!existsSync(tempDir)) {
    await mkdir(tempDir, { recursive: true });
  }

  const inputPath = join(tempDir, `input${format}`);
  await writeFile(inputPath, fileBuffer);

  try {
    // 获取总时长
    const totalDuration = await getAudioDuration(fileBuffer, mimeType);

    if (totalDuration === 0) {
      // 无法获取时长，返回原文件
      return [{
        buffer: fileBuffer,
        startTime: 0,
        endTime: 0,
        index: 0,
      }];
    }

    console.log(`音频总时长: ${Math.floor(totalDuration / 60)}分${Math.floor(totalDuration % 60)}秒`);

    const segments: AudioSegment[] = [];
    const numSegments = Math.ceil(totalDuration / SEGMENT_DURATION);

    for (let i = 0; i < numSegments; i++) {
      const startTime = i * SEGMENT_DURATION;
      const endTime = Math.min((i + 1) * SEGMENT_DURATION, totalDuration);
      const outputPath = join(tempDir, `segment_${i}${format}`);

      console.log(`切分第 ${i + 1}/${numSegments} 段: ${startTime}s - ${endTime}s`);

      try {
        // 使用 ffmpeg 切分音频
        const duration = endTime - startTime;
        await execAsync(
          `ffmpeg -y -ss ${startTime} -t ${duration} -i "${inputPath}" -c copy "${outputPath}"`
        );

        // 读取切分后的文件
        const fs = await import('fs/promises');
        const segmentBuffer = await fs.readFile(outputPath);

        segments.push({
          buffer: segmentBuffer,
          startTime,
          endTime,
          index: i,
        });

        // 清理临时文件
        await unlink(outputPath).catch(() => {});
      } catch (error) {
        console.error(`切分第 ${i + 1} 段失败:`, error);
      }
    }

    // 清理输入文件
    await unlink(inputPath).catch(() => {});

    // 如果切分失败，返回原文件
    if (segments.length === 0) {
      return [{
        buffer: fileBuffer,
        startTime: 0,
        endTime: totalDuration,
        index: 0,
      }];
    }

    return segments;
  } catch (error) {
    // 清理输入文件
    await unlink(inputPath).catch(() => {});
    console.error('切分音频失败:', error);

    // 出错时返回原文件
    return [{
      buffer: fileBuffer,
      startTime: 0,
      endTime: 0,
      index: 0,
    }];
  }
}

/**
 * 清理临时文件
 */
export async function cleanup(files: string[]): Promise<void> {
  await Promise.allSettled(
    files.map(file => unlink(file).catch(() => {}))
  );
}
