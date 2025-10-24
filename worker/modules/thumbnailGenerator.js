const sharp = require('sharp');
const Jimp = require('jimp');
const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');

const execAsync = promisify(exec);

/**
 * Thumbnail Generator Module
 * Creates eye-catching thumbnails with text overlays
 */
class ThumbnailGenerator {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  async generate(videoPath, text, outputPath) {
    try {
      // Step 1: Extract best frame from video
      const framePath = await this.extractBestFrame(videoPath);

      // Step 2: Add text overlay
      if (this.config.thumbnail.add_text_overlay) {
        await this.addTextOverlay(framePath, text, outputPath);
      } else {
        await sharp(framePath)
          .resize(this.config.thumbnail.width, this.config.thumbnail.height, {
            fit: 'cover'
          })
          .jpeg({ quality: 90 })
          .toFile(outputPath);
      }

      return outputPath;

    } catch (error) {
      this.logger.error(`Thumbnail generation failed: ${error.message}`);
      throw error;
    }
  }

  async extractBestFrame(videoPath) {
    // Extract middle frame (often has subject centered)
    // For better results, analyze multiple frames and pick the most expressive

    const tempFrame = videoPath.replace(path.extname(videoPath), '_frame.jpg');

    // Get video duration first
    const probeCommand = `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`;
    const { stdout: durationStr } = await execAsync(probeCommand);
    const duration = parseFloat(durationStr.trim());

    // Extract frame from middle
    const timestamp = duration / 2;

    const command = `ffmpeg -ss ${timestamp} -i "${videoPath}" -vframes 1 -q:v 2 "${tempFrame}" -y`;

    await execAsync(command);

    return tempFrame;
  }

  async addTextOverlay(imagePath, text, outputPath) {
    const { width, height } = this.config.thumbnail;
    const style = this.config.thumbnail.text_overlay_style;

    // Load and resize image using Jimp
    const image = await Jimp.read(imagePath);
    image.resize(width, height);

    // Add dark overlay at bottom for text
    const overlayHeight = Math.floor(height * 0.3);
    for (let y = height - overlayHeight; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const rgba = Jimp.intToRGBA(image.getPixelColor(x, y));
        const darkened = Jimp.rgbaToInt(
          Math.floor(rgba.r * 0.4),
          Math.floor(rgba.g * 0.4),
          Math.floor(rgba.b * 0.4),
          255
        );
        image.setPixelColor(darkened, x, y);
      }
    }

    // Load font
    const font = await Jimp.loadFont(Jimp.FONT_SANS_64_WHITE);

    // Add text
    const textY = height - overlayHeight + 40;
    image.print(
      font,
      40,
      textY,
      {
        text: text.toUpperCase(),
        alignmentX: Jimp.HORIZONTAL_ALIGN_CENTER,
        alignmentY: Jimp.VERTICAL_ALIGN_MIDDLE
      },
      width - 80,
      overlayHeight - 80
    );

    // Save
    await image.quality(90).writeAsync(outputPath);

    return outputPath;
  }

  wrapText(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    words.forEach(word => {
      const testLine = currentLine + (currentLine ? ' ' : '') + word;
      const metrics = ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    });

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  }

  async extractExpressiveFrame(videoPath) {
    // Advanced: Use face detection to find most expressive frame
    // This requires additional dependencies (face-api.js or similar)
    // For now, use middle frame as fallback

    return this.extractBestFrame(videoPath);
  }
}

module.exports = ThumbnailGenerator;
