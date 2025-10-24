const ffmpeg = require('fluent-ffmpeg');
const { promisify } = require('util');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const execAsync = promisify(exec);

/**
 * Video Editor Module
 * Cuts clips and adds hardcoded subtitles
 */
class VideoEditor {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  async createClip(sourceVideo, clipData, outputPath) {
    // Step 1: Cut the clip
    const cutPath = outputPath.replace('.mp4', '_cut.mp4');
    await this.cutVideo(sourceVideo, clipData.start, clipData.end, cutPath);

    // Step 2: Generate subtitle file
    const srtPath = outputPath.replace('.mp4', '.srt');
    this.generateSubtitles(clipData, srtPath);

    // Step 3: Burn subtitles into video
    await this.burnSubtitles(cutPath, srtPath, outputPath);

    // Step 4: Add fades
    await this.addFades(outputPath);

    // Cleanup temp files
    fs.unlinkSync(cutPath);
    fs.unlinkSync(srtPath);

    return outputPath;
  }

  async cutVideo(sourceVideo, startTime, endTime, outputPath) {
    return new Promise((resolve, reject) => {
      ffmpeg(sourceVideo)
        .setStartTime(startTime)
        .setDuration(endTime - startTime)
        .outputOptions([
          '-c:v libx264',
          '-preset fast',
          '-crf 23',
          '-c:a aac',
          '-b:a 128k'
        ])
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (err) => reject(err))
        .run();
    });
  }

  generateSubtitles(clipData, srtPath) {
    const subtitleConfig = this.config.editing.subtitles;
    const charsPerLine = subtitleConfig.chars_per_line;
    const maxLines = subtitleConfig.max_lines;

    let srtContent = '';
    let subtitleIndex = 1;

    // Group words into caption chunks
    const chunks = this.groupWordsIntoChunks(clipData.words, charsPerLine, maxLines);

    chunks.forEach(chunk => {
      const start = this.formatSRTTime(chunk.start - clipData.start);
      const end = this.formatSRTTime(chunk.end - clipData.start);

      srtContent += `${subtitleIndex}\n`;
      srtContent += `${start} --> ${end}\n`;
      srtContent += `${chunk.text}\n\n`;

      subtitleIndex++;
    });

    fs.writeFileSync(srtPath, srtContent, 'utf8');
  }

  groupWordsIntoChunks(words, charsPerLine, maxLines) {
    const chunks = [];
    let currentChunk = {
      text: '',
      start: null,
      end: null,
      lines: 1
    };

    words.forEach((word, idx) => {
      const wordText = word.word || word.text;

      // Initialize chunk
      if (!currentChunk.start) {
        currentChunk.start = word.start;
      }

      // Check if adding this word exceeds line length
      const testLine = currentChunk.text + (currentChunk.text ? ' ' : '') + wordText;

      if (testLine.length > charsPerLine && currentChunk.lines < maxLines) {
        // Start new line within same chunk
        currentChunk.text += '\n' + wordText;
        currentChunk.lines++;
        currentChunk.end = word.end;
      } else if (testLine.length > charsPerLine && currentChunk.lines >= maxLines) {
        // Finalize current chunk and start new one
        chunks.push({ ...currentChunk });
        currentChunk = {
          text: wordText,
          start: word.start,
          end: word.end,
          lines: 1
        };
      } else {
        // Add word to current line
        currentChunk.text = testLine;
        currentChunk.end = word.end;
      }
    });

    // Add final chunk
    if (currentChunk.text) {
      chunks.push(currentChunk);
    }

    return chunks;
  }

  formatSRTTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const millis = Math.floor((seconds % 1) * 1000);

    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
  }

  async burnSubtitles(videoPath, srtPath, outputPath) {
    const subtitleConfig = this.config.editing.subtitles;

    // Escape Windows paths for FFmpeg
    const escapedSrtPath = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');

    // Build subtitle filter with styling
    const subtitleFilter = `subtitles='${escapedSrtPath}':force_style='` +
      `FontName=${subtitleConfig.font},` +
      `FontSize=${subtitleConfig.size},` +
      `PrimaryColour=&H00FFFFFF,` + // White
      `OutlineColour=&H00000000,` + // Black outline
      `Outline=${subtitleConfig.stroke_width},` +
      `Bold=1,` +
      `Alignment=2,` + // Bottom center
      `MarginV=${subtitleConfig.margin_bottom}'`;

    const command = `ffmpeg -i "${videoPath}" -vf "${subtitleFilter}" -c:a copy "${outputPath}" -y`;

    try {
      await execAsync(command);
      return outputPath;
    } catch (error) {
      this.logger.error(`Failed to burn subtitles: ${error.message}`);
      throw error;
    }
  }

  async addFades(videoPath) {
    const fadeDuration = this.config.editing.fade_duration;

    // Add audio fade in/out
    const tempPath = videoPath.replace('.mp4', '_fade.mp4');

    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .audioFilters([
          `afade=t=in:st=0:d=${fadeDuration}`,
          `afade=t=out:st=${fadeDuration}:d=${fadeDuration}`
        ])
        .output(tempPath)
        .on('end', () => {
          fs.renameSync(tempPath, videoPath);
          resolve(videoPath);
        })
        .on('error', (err) => reject(err))
        .run();
    });
  }

  async addIntroOutro(videoPath) {
    // Optional: Add branded intro/outro
    if (this.config.editing.add_intro || this.config.editing.add_outro) {
      const parts = [];

      if (this.config.editing.add_intro && fs.existsSync(this.config.editing.intro_path)) {
        parts.push(this.config.editing.intro_path);
      }

      parts.push(videoPath);

      if (this.config.editing.add_outro && fs.existsSync(this.config.editing.outro_path)) {
        parts.push(this.config.editing.outro_path);
      }

      if (parts.length > 1) {
        const outputPath = videoPath.replace('.mp4', '_final.mp4');
        await this.concatenateVideos(parts, outputPath);
        fs.renameSync(outputPath, videoPath);
      }
    }
  }

  async concatenateVideos(parts, outputPath) {
    // Create concat file
    const concatFile = outputPath.replace('.mp4', '_concat.txt');
    const fileList = parts.map(p => `file '${p}'`).join('\n');
    fs.writeFileSync(concatFile, fileList);

    const command = `ffmpeg -f concat -safe 0 -i "${concatFile}" -c copy "${outputPath}" -y`;

    try {
      await execAsync(command);
      fs.unlinkSync(concatFile);
      return outputPath;
    } catch (error) {
      this.logger.error(`Failed to concatenate videos: ${error.message}`);
      throw error;
    }
  }
}

module.exports = VideoEditor;
