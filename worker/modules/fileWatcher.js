const chokidar = require('chokidar');
const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');

/**
 * File Watcher Module
 * Monitors input folder for new podcast episodes
 */
class FileWatcher extends EventEmitter {
  constructor(config, logger) {
    super();
    this.config = config;
    this.logger = logger;
    this.watcher = null;
    this.processedFiles = new Set();
  }

  start() {
    const watchPath = this.config.input.path;
    const supportedFormats = this.config.input.supported_formats.map(f => `*.${f}`);

    this.logger.info(`Starting file watcher on: ${watchPath}`);

    // Initialize chokidar watcher
    this.watcher = chokidar.watch(watchPath, {
      ignored: /(^|[\/\\])\../, // ignore dotfiles
      persistent: true,
      ignoreInitial: false, // process existing files on startup
      awaitWriteFinish: {
        stabilityThreshold: 2000,
        pollInterval: 100
      }
    });

    this.watcher
      .on('add', (filePath) => this.handleFileAdd(filePath))
      .on('error', (error) => this.logger.error(`Watcher error: ${error.message}`))
      .on('ready', () => this.logger.info('File watcher initialized'));
  }

  handleFileAdd(filePath) {
    // Check if file is supported format
    const ext = path.extname(filePath).toLowerCase().substring(1);
    if (!this.config.input.supported_formats.includes(ext)) {
      return;
    }

    // Check if already processed
    if (this.processedFiles.has(filePath)) {
      return;
    }

    // Validate file exists and has size
    try {
      const stats = fs.statSync(filePath);
      if (stats.size === 0) {
        this.logger.warn(`Skipping empty file: ${filePath}`);
        return;
      }

      this.logger.info(`New file detected: ${path.basename(filePath)} (${this.formatBytes(stats.size)})`);
      this.processedFiles.add(filePath);

      // Emit event for processing
      this.emit('newFile', filePath);

    } catch (error) {
      this.logger.error(`Error checking file ${filePath}: ${error.message}`);
    }
  }

  formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  stop() {
    if (this.watcher) {
      this.watcher.close();
      this.logger.info('File watcher stopped');
    }
  }
}

module.exports = FileWatcher;
