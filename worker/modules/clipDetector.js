const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');

const execAsync = promisify(exec);

/**
 * Clip Detection Module
 * Analyzes transcript and audio to find viral-worthy segments
 *
 * Scoring based on:
 * - Speech prosody (energy, pitch variance)
 * - Viral keywords
 * - Sentiment shifts
 * - Engagement prediction (via embeddings)
 */
class ClipDetector {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  async findClips(filePath, transcript) {
    const candidates = this.generateCandidateSegments(transcript);
    this.logger.info(`Generated ${candidates.length} candidate segments`);

    // Score each candidate
    const scoredClips = [];

    for (const candidate of candidates) {
      const score = await this.scoreSegment(filePath, candidate, transcript);
      scoredClips.push({
        ...candidate,
        score: score.total,
        scoreBreakdown: score
      });
    }

    // Sort by score descending
    scoredClips.sort((a, b) => b.score - a.score);

    return scoredClips;
  }

  generateCandidateSegments(transcript) {
    const candidates = [];
    const targetDuration = this.config.clip_detection.target_duration;
    const minDuration = this.config.clip_detection.min_duration;
    const maxDuration = this.config.clip_detection.max_duration;

    // Sliding window approach
    let windowStart = 0;

    while (windowStart < transcript.segments.length) {
      const segment = this.buildSegmentFromWindow(
        transcript,
        windowStart,
        targetDuration
      );

      if (segment && segment.duration >= minDuration && segment.duration <= maxDuration) {
        candidates.push(segment);
      }

      windowStart++;
    }

    return candidates;
  }

  buildSegmentFromWindow(transcript, startIdx, targetDuration) {
    let duration = 0;
    let endIdx = startIdx;
    let text = '';
    let wordsList = [];

    while (endIdx < transcript.segments.length && duration < targetDuration) {
      const segment = transcript.segments[endIdx];
      duration = segment.end - transcript.segments[startIdx].start;

      if (duration <= targetDuration + 5) {
        // Allow 5s buffer
        text += ' ' + segment.text;
        endIdx++;
      } else {
        break;
      }
    }

    if (endIdx === startIdx) return null;

    // Get exact timestamps from segments
    const startTime = transcript.segments[startIdx].start;
    const endTime = transcript.segments[endIdx - 1].end;

    // Adjust to sentence boundaries
    const adjusted = this.adjustToBoundaries(transcript, startTime, endTime);

    // Extract words in range
    const wordsInRange = transcript.words.filter(
      w => w.start >= adjusted.start && w.end <= adjusted.end
    );

    return {
      start: adjusted.start,
      end: adjusted.end,
      duration: adjusted.end - adjusted.start,
      transcript: text.trim(),
      words: wordsInRange
    };
  }

  adjustToBoundaries(transcript, start, end) {
    // Find sentence boundaries (periods, exclamation, question marks)
    const punctuation = /[.!?]/;

    // Expand start backwards to sentence start
    let adjustedStart = start;
    for (let i = 0; i < transcript.words.length; i++) {
      const word = transcript.words[i];
      if (word.start >= start) {
        // Found first word, now look backwards for punctuation
        for (let j = i - 1; j >= 0; j--) {
          if (punctuation.test(transcript.words[j].word)) {
            adjustedStart = transcript.words[j + 1]?.start || start;
            break;
          }
        }
        break;
      }
    }

    // Expand end forward to sentence end
    let adjustedEnd = end;
    for (let i = transcript.words.length - 1; i >= 0; i--) {
      const word = transcript.words[i];
      if (word.end <= end) {
        // Found last word, now look forward for punctuation
        for (let j = i; j < transcript.words.length; j++) {
          if (punctuation.test(transcript.words[j].word)) {
            adjustedEnd = transcript.words[j].end;
            break;
          }
        }
        break;
      }
    }

    return { start: adjustedStart, end: adjustedEnd };
  }

  async scoreSegment(filePath, segment, transcript) {
    const weights = this.config.clip_detection.weights;

    // 1. Prosody score (speech energy, variance)
    const prosodyScore = await this.scoreProsody(filePath, segment);

    // 2. Keyword score
    const keywordScore = this.scoreKeywords(segment.transcript);

    // 3. Sentiment score (emotional shifts)
    const sentimentScore = this.scoreSentiment(segment, transcript);

    // 4. Engagement score (ML-based)
    const engagementScore = await this.scoreEngagement(segment.transcript);

    const total =
      prosodyScore * weights.prosody +
      keywordScore * weights.keywords +
      sentimentScore * weights.sentiment +
      engagementScore * weights.engagement;

    return {
      total,
      prosody: prosodyScore,
      keywords: keywordScore,
      sentiment: sentimentScore,
      engagement: engagementScore
    };
  }

  async scoreProsody(filePath, segment) {
    try {
      // Use FFmpeg to analyze audio features in the segment
      // Extract volume stats (RMS, peak)
      const command = `ffmpeg -i "${filePath}" -ss ${segment.start} -t ${segment.duration} -af "volumedetect,astats" -f null - 2>&1`;

      const { stdout, stderr } = await execAsync(command);
      const output = stdout + stderr;

      // Parse volume detect
      const meanVolumeMatch = output.match(/mean_volume:\s*([-\d.]+)\s*dB/);
      const maxVolumeMatch = output.match(/max_volume:\s*([-\d.]+)\s*dB/);

      const meanVolume = meanVolumeMatch ? parseFloat(meanVolumeMatch[1]) : -30;
      const maxVolume = maxVolumeMatch ? parseFloat(maxVolumeMatch[1]) : -10;

      // Normalize to 0-1 (louder = higher score)
      const volumeScore = Math.min(1, Math.max(0, (meanVolume + 40) / 40));
      const dynamicRange = Math.abs(maxVolume - meanVolume);
      const dynamicScore = Math.min(1, dynamicRange / 20);

      return (volumeScore * 0.6 + dynamicScore * 0.4);
    } catch (error) {
      this.logger.warn(`Prosody analysis failed: ${error.message}`);
      return 0.5; // Default neutral score
    }
  }

  scoreKeywords(text) {
    const keywords = this.config.clip_detection.keywords;
    const lowerText = text.toLowerCase();

    let matches = 0;
    keywords.forEach(keyword => {
      if (lowerText.includes(keyword.toLowerCase())) {
        matches++;
      }
    });

    // Normalize by total keywords
    return Math.min(1, matches / 3); // 3+ keywords = max score
  }

  scoreSentiment(segment, transcript) {
    // Simple sentiment analysis based on punctuation and word patterns
    const text = segment.transcript;

    let score = 0.5; // neutral baseline

    // Exclamation marks = excitement
    const exclamations = (text.match(/!/g) || []).length;
    score += Math.min(0.2, exclamations * 0.1);

    // Question marks = engagement
    const questions = (text.match(/\?/g) || []).length;
    score += Math.min(0.15, questions * 0.075);

    // All caps words = emphasis
    const capsWords = (text.match(/\b[A-Z]{2,}\b/g) || []).length;
    score += Math.min(0.15, capsWords * 0.05);

    // Detect sentiment shifts by comparing to surrounding segments
    // (Simple version: just check if this segment stands out)

    return Math.min(1, score);
  }

  async scoreEngagement(text) {
    try {
      // Use OpenAI embeddings to predict engagement
      // Compare similarity to known viral clips
      const viralPatterns = [
        "this changed everything",
        "nobody talks about this",
        "the truth is shocking",
        "what if I told you",
        "you won't believe this"
      ];

      const response = await this.openai.embeddings.create({
        model: "text-embedding-3-small",
        input: [text, ...viralPatterns]
      });

      const embeddings = response.data.map(d => d.embedding);
      const clipEmbedding = embeddings[0];
      const viralEmbeddings = embeddings.slice(1);

      // Calculate cosine similarity to viral patterns
      let maxSimilarity = 0;
      viralEmbeddings.forEach(viralEmb => {
        const similarity = this.cosineSimilarity(clipEmbedding, viralEmb);
        maxSimilarity = Math.max(maxSimilarity, similarity);
      });

      return maxSimilarity;

    } catch (error) {
      this.logger.warn(`Engagement scoring failed: ${error.message}`);
      return 0.5; // Default neutral
    }
  }

  cosineSimilarity(a, b) {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}

module.exports = ClipDetector;
