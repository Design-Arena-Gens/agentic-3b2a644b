#!/usr/bin/env node

/**
 * Main Worker Process - Orchestrates the entire pipeline
 *
 * Flow:
 * 1. Watch input folder for new episodes
 * 2. Process episodes through pipeline
 * 3. Schedule uploads at configured times
 * 4. Monitor and log all activities
 */

const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('./utils/config');
const { createLogger } = require('./utils/logger');
const FileWatcher = require('./modules/fileWatcher');
const TranscriptionEngine = require('./modules/transcription');
const ClipDetector = require('./modules/clipDetector');
const VideoEditor = require('./modules/videoEditor');
const ContentGenerator = require('./modules/contentGenerator');
const ThumbnailGenerator = require('./modules/thumbnailGenerator');
const UploadScheduler = require('./modules/uploadScheduler');
const { sendAlert } = require('./utils/alerts');

// Initialize
const config = loadConfig();
const logger = createLogger(config.logging);

class PodcastClipperPipeline {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.queue = [];
    this.processing = false;

    // Initialize modules
    this.fileWatcher = new FileWatcher(config, logger);
    this.transcription = new TranscriptionEngine(config, logger);
    this.clipDetector = new ClipDetector(config, logger);
    this.videoEditor = new VideoEditor(config, logger);
    this.contentGenerator = new ContentGenerator(config, logger);
    this.thumbnailGenerator = new ThumbnailGenerator(config, logger);
    this.uploadScheduler = new UploadScheduler(config, logger);

    // Ensure directories exist
    this.ensureDirectories();
  }

  ensureDirectories() {
    const dirs = [
      this.config.storage.output_dir,
      this.config.storage.temp_dir,
      this.config.storage.archive_dir,
      path.dirname(this.config.logging.log_file),
      this.config.input.path
    ];

    dirs.forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        this.logger.info(`Created directory: ${dir}`);
      }
    });
  }

  async start() {
    this.logger.info('🚀 Podcast Clipper Pipeline Starting...');
    this.logger.info(`📁 Watching: ${this.config.input.path}`);
    this.logger.info(`⏰ Upload Schedule: ${this.config.upload.schedule.join(', ')}`);

    // Start file watcher
    this.fileWatcher.on('newFile', (filePath) => this.handleNewFile(filePath));
    this.fileWatcher.start();

    // Start upload scheduler (cron jobs for daily uploads)
    this.uploadScheduler.start();

    // Process any existing files in queue
    this.processQueue();

    this.logger.info('✅ Pipeline is running. Press Ctrl+C to stop.');
  }

  async handleNewFile(filePath) {
    this.logger.info(`📥 New file detected: ${path.basename(filePath)}`);

    // Add to queue
    this.queue.push({
      filePath,
      addedAt: new Date(),
      status: 'pending'
    });

    // Start processing if not already running
    if (!this.processing) {
      this.processQueue();
    }
  }

  async processQueue() {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift();

      try {
        await this.processEpisode(job.filePath);
      } catch (error) {
        this.logger.error(`Failed to process ${job.filePath}: ${error.message}`);
        await sendAlert(this.config, {
          type: 'error',
          message: `Pipeline failed for ${path.basename(job.filePath)}`,
          error: error.message
        });
      }
    }

    this.processing = false;
  }

  async processEpisode(filePath) {
    const episodeName = path.basename(filePath, path.extname(filePath));
    const tempDir = path.join(this.config.storage.temp_dir, episodeName);

    fs.mkdirSync(tempDir, { recursive: true });

    this.logger.info(`\n${'='.repeat(60)}`);
    this.logger.info(`📼 Processing Episode: ${episodeName}`);
    this.logger.info(`${'='.repeat(60)}`);

    try {
      // Step 1: Transcription
      this.logger.info('🎤 Step 1/6: Transcribing audio...');
      const transcript = await this.transcription.transcribe(filePath);

      if (!transcript || transcript.confidence < this.config.transcription.min_confidence) {
        throw new Error(`Transcription confidence too low: ${transcript?.confidence}`);
      }

      fs.writeFileSync(
        path.join(tempDir, 'transcript.json'),
        JSON.stringify(transcript, null, 2)
      );
      this.logger.info(`✅ Transcription complete (${transcript.words.length} words, ${transcript.confidence.toFixed(2)} confidence)`);

      // Step 2: Clip Detection
      this.logger.info('🎯 Step 2/6: Detecting highlight clips...');
      const clips = await this.clipDetector.findClips(filePath, transcript);

      if (clips.length === 0) {
        throw new Error('No suitable clips found');
      }

      this.logger.info(`✅ Found ${clips.length} clips (using top ${this.config.clip_detection.clips_per_episode})`);

      // Process top N clips
      const topClips = clips.slice(0, this.config.clip_detection.clips_per_episode);

      for (let i = 0; i < topClips.length; i++) {
        const clip = topClips[i];
        const clipNum = i + 1;

        this.logger.info(`\n📹 Processing Clip ${clipNum}/${topClips.length}`);
        this.logger.info(`   Score: ${clip.score.toFixed(2)} | Duration: ${clip.duration.toFixed(1)}s`);
        this.logger.info(`   Time: ${this.formatTime(clip.start)} - ${this.formatTime(clip.end)}`);

        // Step 3: Video Editing (cut + subtitles)
        this.logger.info('✂️  Step 3/6: Editing video and adding subtitles...');
        const editedClipPath = await this.videoEditor.createClip(
          filePath,
          clip,
          path.join(tempDir, `clip_${clipNum}.mp4`)
        );
        this.logger.info(`✅ Video edited with hardcoded subtitles`);

        // Step 4: Content Generation (caption + hashtags)
        this.logger.info('✍️  Step 4/6: Generating caption and hashtags...');
        const content = await this.contentGenerator.generate(clip.transcript, episodeName);

        fs.writeFileSync(
          path.join(tempDir, `clip_${clipNum}_metadata.json`),
          JSON.stringify(content, null, 2)
        );
        this.logger.info(`✅ Caption: "${content.caption}"`);

        // Step 5: Thumbnail Generation
        this.logger.info('🖼️  Step 5/6: Generating thumbnail...');
        const thumbnailPath = await this.thumbnailGenerator.generate(
          editedClipPath,
          content.thumbnail_text || content.caption.split(' ').slice(0, 4).join(' '),
          path.join(tempDir, `clip_${clipNum}_thumb.jpg`)
        );
        this.logger.info(`✅ Thumbnail created`);

        // Step 6: Schedule Upload
        this.logger.info('📤 Step 6/6: Scheduling upload...');
        await this.uploadScheduler.scheduleClip({
          videoPath: editedClipPath,
          thumbnailPath: thumbnailPath,
          title: content.title,
          description: content.description,
          hashtags: content.hashtags,
          caption: content.caption,
          episodeName: episodeName,
          clipNumber: clipNum,
          commentHook: this.getRandomCommentTemplate()
        });
        this.logger.info(`✅ Clip scheduled for upload`);
      }

      // Archive original file
      if (this.config.storage.archive_processed) {
        const archivePath = path.join(this.config.storage.archive_dir, path.basename(filePath));
        fs.copyFileSync(filePath, archivePath);
        fs.unlinkSync(filePath);
        this.logger.info(`📦 Original file archived`);
      }

      this.logger.info(`\n✅ Episode processing complete: ${episodeName}`);
      this.logger.info(`${'='.repeat(60)}\n`);

    } catch (error) {
      this.logger.error(`❌ Error processing episode: ${error.message}`);
      throw error;
    }
  }

  getRandomCommentTemplate() {
    const templates = this.config.upload.comment_templates;
    return templates[Math.floor(Math.random() * templates.length)];
  }

  formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  async stop() {
    this.logger.info('🛑 Shutting down pipeline...');
    this.fileWatcher.stop();
    this.uploadScheduler.stop();
    this.logger.info('👋 Pipeline stopped');
    process.exit(0);
  }
}

// Main execution
async function main() {
  const pipeline = new PodcastClipperPipeline(config, logger);

  // Handle graceful shutdown
  process.on('SIGINT', () => pipeline.stop());
  process.on('SIGTERM', () => pipeline.stop());

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught exception: ${error.message}`);
    sendAlert(config, {
      type: 'critical',
      message: 'Pipeline crashed',
      error: error.message
    });
    process.exit(1);
  });

  await pipeline.start();
}

// Run if executed directly
if (require.main === module) {
  main().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = PodcastClipperPipeline;
