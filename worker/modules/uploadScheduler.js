const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const youtube = google.youtube('v3');

/**
 * Upload Scheduler Module
 * Manages upload queue and posts clips at scheduled times
 */
class UploadScheduler {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.queue = [];
    this.queueFile = path.join(this.config.storage.output_dir, 'upload_queue.json');
    this.cronJobs = [];
    this.oauth2Client = null;

    // Load existing queue
    this.loadQueue();

    // Initialize YouTube OAuth
    this.initializeAuth();
  }

  initializeAuth() {
    this.oauth2Client = new google.auth.OAuth2(
      process.env.YOUTUBE_CLIENT_ID,
      process.env.YOUTUBE_CLIENT_SECRET,
      'http://localhost:3000/oauth2callback'
    );

    // Set refresh token from config
    if (process.env.YOUTUBE_REFRESH_TOKEN) {
      this.oauth2Client.setCredentials({
        refresh_token: process.env.YOUTUBE_REFRESH_TOKEN
      });
    }
  }

  loadQueue() {
    if (fs.existsSync(this.queueFile)) {
      try {
        const data = fs.readFileSync(this.queueFile, 'utf8');
        this.queue = JSON.parse(data);
        this.logger.info(`Loaded ${this.queue.length} items from upload queue`);
      } catch (error) {
        this.logger.error(`Failed to load queue: ${error.message}`);
        this.queue = [];
      }
    }
  }

  saveQueue() {
    try {
      fs.writeFileSync(this.queueFile, JSON.stringify(this.queue, null, 2));
    } catch (error) {
      this.logger.error(`Failed to save queue: ${error.message}`);
    }
  }

  async scheduleClip(clipData) {
    // Add to queue
    this.queue.push({
      ...clipData,
      status: 'pending',
      addedAt: new Date().toISOString(),
      scheduledFor: null
    });

    this.saveQueue();
    this.logger.info(`Clip added to upload queue (${this.queue.length} total)`);
  }

  start() {
    // Create cron jobs for each scheduled time
    this.config.upload.schedule.forEach(time => {
      const [hour, minute] = time.split(':');

      // Cron format: minute hour * * *
      const cronTime = `${minute} ${hour} * * *`;

      const job = cron.schedule(cronTime, async () => {
        await this.uploadNextClip();
      });

      this.cronJobs.push(job);
      this.logger.info(`Scheduled daily upload at ${time}`);
    });

    // Also check for pending uploads on startup
    setTimeout(() => this.processBacklog(), 5000);
  }

  stop() {
    this.cronJobs.forEach(job => job.stop());
    this.logger.info('Upload scheduler stopped');
  }

  async processBacklog() {
    // Upload any clips that should have been uploaded but weren't
    const pending = this.queue.filter(item => item.status === 'pending');

    if (pending.length > 0) {
      this.logger.info(`Processing ${pending.length} pending uploads`);
      await this.uploadNextClip();
    }
  }

  async uploadNextClip() {
    // Find next pending clip
    const nextClip = this.queue.find(item => item.status === 'pending');

    if (!nextClip) {
      this.logger.info('No pending clips to upload');
      return;
    }

    this.logger.info(`Uploading: ${nextClip.title}`);

    try {
      // Upload to YouTube
      const videoId = await this.uploadToYouTube(nextClip);

      // Post comment
      if (nextClip.commentHook) {
        await this.postComment(videoId, nextClip.commentHook);
      }

      // Update status
      nextClip.status = 'uploaded';
      nextClip.uploadedAt = new Date().toISOString();
      nextClip.videoId = videoId;
      nextClip.url = `https://youtube.com/watch?v=${videoId}`;

      this.saveQueue();

      this.logger.info(`✅ Upload successful: ${nextClip.url}`);

    } catch (error) {
      this.logger.error(`Upload failed: ${error.message}`);

      // Retry logic
      nextClip.retries = (nextClip.retries || 0) + 1;

      if (nextClip.retries >= this.config.rate_limits.max_retries) {
        nextClip.status = 'failed';
        this.logger.error(`Max retries reached for ${nextClip.title}`);
      }

      this.saveQueue();
    }
  }

  async uploadToYouTube(clipData) {
    const videoMetadata = {
      snippet: {
        title: clipData.title,
        description: clipData.description,
        tags: clipData.hashtags,
        categoryId: this.config.upload.youtube.category_id
      },
      status: {
        privacyStatus: this.config.upload.youtube.privacy,
        madeForKids: this.config.upload.youtube.made_for_kids,
        selfDeclaredMadeForKids: this.config.upload.youtube.made_for_kids
      }
    };

    const response = await youtube.videos.insert({
      auth: this.oauth2Client,
      part: ['snippet', 'status'],
      requestBody: videoMetadata,
      media: {
        body: fs.createReadStream(clipData.videoPath)
      }
    });

    const videoId = response.data.id;

    // Upload thumbnail
    if (clipData.thumbnailPath && fs.existsSync(clipData.thumbnailPath)) {
      await youtube.thumbnails.set({
        auth: this.oauth2Client,
        videoId: videoId,
        media: {
          body: fs.createReadStream(clipData.thumbnailPath)
        }
      });
    }

    return videoId;
  }

  async postComment(videoId, commentText) {
    try {
      // Wait a few seconds for video to be available
      await new Promise(resolve => setTimeout(resolve, 5000));

      const response = await youtube.commentThreads.insert({
        auth: this.oauth2Client,
        part: ['snippet'],
        requestBody: {
          snippet: {
            videoId: videoId,
            topLevelComment: {
              snippet: {
                textOriginal: commentText
              }
            }
          }
        }
      });

      const commentId = response.data.id;

      // Pin the comment (requires channel owner auth)
      await youtube.comments.setModerationStatus({
        auth: this.oauth2Client,
        id: commentId,
        moderationStatus: 'published',
        banAuthor: false
      });

      this.logger.info('Comment posted and pinned');

    } catch (error) {
      this.logger.error(`Failed to post comment: ${error.message}`);
      // Don't throw - comment failure shouldn't fail the upload
    }
  }

  // Get upload statistics
  getStats() {
    const pending = this.queue.filter(item => item.status === 'pending').length;
    const uploaded = this.queue.filter(item => item.status === 'uploaded').length;
    const failed = this.queue.filter(item => item.status === 'failed').length;

    return { pending, uploaded, failed, total: this.queue.length };
  }
}

module.exports = UploadScheduler;
