#!/usr/bin/env node

/**
 * Test Pipeline Script
 *
 * Tests the entire pipeline with a sample audio file
 * without actually uploading to YouTube
 */

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { loadConfig } = require('../worker/utils/config');
const { createLogger } = require('../worker/utils/logger');
const TranscriptionEngine = require('../worker/modules/transcription');
const ClipDetector = require('../worker/modules/clipDetector');
const VideoEditor = require('../worker/modules/videoEditor');
const ContentGenerator = require('../worker/modules/contentGenerator');
const ThumbnailGenerator = require('../worker/modules/thumbnailGenerator');

async function testPipeline() {
  console.log('\n🧪 Testing Podcast Clipper Pipeline\n');

  // Load config
  const config = loadConfig();
  const logger = createLogger(config.logging);

  // Check for test file
  const testFile = process.argv[2];

  if (!testFile || !fs.existsSync(testFile)) {
    console.error('❌ Please provide a valid audio/video file path');
    console.error('\nUsage: node scripts/test-pipeline.js <path-to-audio-file>\n');
    console.error('Example: node scripts/test-pipeline.js ./test/sample.mp3\n');
    process.exit(1);
  }

  console.log(`📁 Test file: ${path.basename(testFile)}\n`);

  // Create test output directory
  const testOutputDir = path.join(process.cwd(), 'test-output');
  if (!fs.existsSync(testOutputDir)) {
    fs.mkdirSync(testOutputDir, { recursive: true });
  }

  try {
    // Step 1: Transcription
    console.log('🎤 Step 1: Transcription');
    console.log('─────────────────────────────────');
    const transcription = new TranscriptionEngine(config, logger);
    const transcript = await transcription.transcribe(testFile);

    console.log(`✅ Transcription complete`);
    console.log(`   Words: ${transcript.words.length}`);
    console.log(`   Duration: ${transcript.duration.toFixed(1)}s`);
    console.log(`   Confidence: ${transcript.confidence.toFixed(2)}`);
    console.log(`   First 100 chars: "${transcript.text.substring(0, 100)}..."\n`);

    // Save transcript
    fs.writeFileSync(
      path.join(testOutputDir, 'transcript.json'),
      JSON.stringify(transcript, null, 2)
    );

    // Step 2: Clip Detection
    console.log('🎯 Step 2: Clip Detection');
    console.log('─────────────────────────────────');
    const clipDetector = new ClipDetector(config, logger);
    const clips = await clipDetector.findClips(testFile, transcript);

    console.log(`✅ Found ${clips.length} potential clips`);

    if (clips.length === 0) {
      console.log('❌ No clips detected. Try lowering detection thresholds.\n');
      return;
    }

    // Show top 3 clips
    console.log('\n📊 Top 3 Clips:');
    clips.slice(0, 3).forEach((clip, i) => {
      console.log(`\n${i + 1}. Score: ${clip.score.toFixed(2)}`);
      console.log(`   Time: ${formatTime(clip.start)} - ${formatTime(clip.end)} (${clip.duration.toFixed(1)}s)`);
      console.log(`   Breakdown: Prosody=${clip.scoreBreakdown.prosody.toFixed(2)}, Keywords=${clip.scoreBreakdown.keywords.toFixed(2)}, Sentiment=${clip.scoreBreakdown.sentiment.toFixed(2)}, Engagement=${clip.scoreBreakdown.engagement.toFixed(2)}`);
      console.log(`   Text: "${clip.transcript.substring(0, 80)}..."`);
    });

    // Use top clip for rest of test
    const topClip = clips[0];
    console.log(`\n✅ Using top clip for video generation\n`);

    // Step 3: Video Editing
    console.log('✂️  Step 3: Video Editing');
    console.log('─────────────────────────────────');
    const videoEditor = new VideoEditor(config, logger);
    const videoPath = path.join(testOutputDir, 'test-clip.mp4');

    await videoEditor.createClip(testFile, topClip, videoPath);

    console.log(`✅ Video edited with subtitles`);
    console.log(`   Output: ${videoPath}\n`);

    // Step 4: Content Generation
    console.log('✍️  Step 4: Content Generation');
    console.log('─────────────────────────────────');
    const contentGenerator = new ContentGenerator(config, logger);
    const content = await contentGenerator.generate(
      topClip.transcript,
      path.basename(testFile, path.extname(testFile))
    );

    console.log(`✅ Content generated`);
    console.log(`   Title: ${content.title}`);
    console.log(`   Caption: ${content.caption}`);
    console.log(`   Hashtags: ${content.hashtags.slice(0, 5).join(', ')}...`);
    console.log(`   Comment: ${content.comment_hook}\n`);

    // Save content
    fs.writeFileSync(
      path.join(testOutputDir, 'content.json'),
      JSON.stringify(content, null, 2)
    );

    // Step 5: Thumbnail
    console.log('🖼️  Step 5: Thumbnail Generation');
    console.log('─────────────────────────────────');
    const thumbnailGenerator = new ThumbnailGenerator(config, logger);
    const thumbnailPath = path.join(testOutputDir, 'thumbnail.jpg');

    await thumbnailGenerator.generate(
      videoPath,
      content.thumbnail_text || content.caption.split(' ').slice(0, 4).join(' '),
      thumbnailPath
    );

    console.log(`✅ Thumbnail created`);
    console.log(`   Output: ${thumbnailPath}\n`);

    // Summary
    console.log('═════════════════════════════════');
    console.log('✅ PIPELINE TEST COMPLETE');
    console.log('═════════════════════════════════\n');
    console.log('📁 Test outputs saved to: test-output/');
    console.log('   • transcript.json - Full transcript with timestamps');
    console.log('   • test-clip.mp4 - Video with hardcoded subtitles');
    console.log('   • thumbnail.jpg - Video thumbnail');
    console.log('   • content.json - Generated caption and metadata\n');
    console.log('🎬 Review the outputs and adjust config.yaml if needed.\n');
    console.log('📤 To enable uploads, configure YouTube OAuth:');
    console.log('   node scripts/setup-youtube-auth.js\n');

  } catch (error) {
    console.error('\n❌ Pipeline test failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Run test
testPipeline().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
