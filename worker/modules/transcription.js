const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');

const execAsync = promisify(exec);

/**
 * Transcription Engine
 * Uses OpenAI Whisper for accurate speech-to-text with word-level timestamps
 */
class TranscriptionEngine {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;

    if (this.config.transcription.engine === 'whisper') {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });
    }
  }

  async transcribe(filePath) {
    const engine = this.config.transcription.engine;

    if (engine === 'whisper') {
      return await this.transcribeWithWhisper(filePath);
    } else {
      throw new Error(`Unsupported transcription engine: ${engine}`);
    }
  }

  async transcribeWithWhisper(filePath) {
    try {
      // Extract audio if video file
      const audioPath = await this.extractAudio(filePath);

      // Use OpenAI Whisper API
      const fileStream = fs.createReadStream(audioPath);

      const response = await this.openai.audio.transcriptions.create({
        file: fileStream,
        model: 'whisper-1',
        language: this.config.transcription.language,
        response_format: 'verbose_json',
        timestamp_granularities: ['word', 'segment']
      });

      // Parse response
      const transcript = {
        text: response.text,
        language: response.language,
        duration: response.duration,
        words: response.words || [],
        segments: response.segments || [],
        confidence: this.calculateConfidence(response)
      };

      // Clean up temp audio if created
      if (audioPath !== filePath) {
        fs.unlinkSync(audioPath);
      }

      return transcript;

    } catch (error) {
      this.logger.error(`Transcription failed: ${error.message}`);
      throw error;
    }
  }

  async extractAudio(filePath) {
    const ext = path.extname(filePath).toLowerCase();

    // If already audio format, return as-is
    if (['.mp3', '.wav', '.m4a'].includes(ext)) {
      return filePath;
    }

    // Extract audio from video using FFmpeg
    const outputPath = path.join(
      path.dirname(filePath),
      path.basename(filePath, ext) + '_audio.mp3'
    );

    this.logger.info('Extracting audio from video...');

    const command = `ffmpeg -i "${filePath}" -vn -ar 16000 -ac 1 -b:a 64k "${outputPath}" -y`;

    try {
      await execAsync(command);
      return outputPath;
    } catch (error) {
      this.logger.error(`Audio extraction failed: ${error.message}`);
      throw error;
    }
  }

  calculateConfidence(response) {
    // Whisper API doesn't provide direct confidence scores
    // Estimate based on segment data quality
    if (response.segments && response.segments.length > 0) {
      // Check for no_speech_prob if available
      const avgNoSpeechProb = response.segments.reduce((sum, seg) => {
        return sum + (seg.no_speech_prob || 0);
      }, 0) / response.segments.length;

      return 1 - avgNoSpeechProb;
    }

    // Default confidence
    return 0.9;
  }

  // Alternative: Local Whisper implementation (for self-hosted)
  async transcribeWithLocalWhisper(filePath) {
    const model = this.config.transcription.model || 'base';
    const outputPath = filePath + '.json';

    // Requires whisper CLI installed: pip install openai-whisper
    const command = `whisper "${filePath}" --model ${model} --output_format json --output_dir "${path.dirname(outputPath)}" --language ${this.config.transcription.language}`;

    try {
      await execAsync(command);

      const result = JSON.parse(fs.readFileSync(outputPath, 'utf8'));

      // Clean up
      fs.unlinkSync(outputPath);

      return {
        text: result.text,
        language: result.language,
        duration: result.duration,
        segments: result.segments,
        words: this.extractWordsFromSegments(result.segments),
        confidence: 0.9 // Whisper doesn't provide confidence
      };
    } catch (error) {
      this.logger.error(`Local Whisper transcription failed: ${error.message}`);
      throw error;
    }
  }

  extractWordsFromSegments(segments) {
    const words = [];
    segments.forEach(segment => {
      if (segment.words) {
        words.push(...segment.words);
      } else {
        // Fallback: split by whitespace with estimated timing
        const segmentWords = segment.text.trim().split(/\s+/);
        const wordDuration = (segment.end - segment.start) / segmentWords.length;

        segmentWords.forEach((word, i) => {
          words.push({
            word: word,
            start: segment.start + (i * wordDuration),
            end: segment.start + ((i + 1) * wordDuration)
          });
        });
      }
    });
    return words;
  }
}

module.exports = TranscriptionEngine;
