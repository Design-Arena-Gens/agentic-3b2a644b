# Podcast Clipper Automation - System Architecture

## Overview

This is a production-grade, end-to-end automation system that converts long-form podcast audio/video into viral short-form clips for YouTube Shorts, TikTok, and Instagram Reels.

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         INPUT SOURCES                            │
│  Google Drive / Dropbox / S3 / Local Folder / RSS Feed          │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                      FILE WATCHER                                │
│  • Monitors input folder                                         │
│  • Detects new episodes                                          │
│  • Validates file formats                                        │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   TRANSCRIPTION ENGINE                           │
│  • OpenAI Whisper API (or local Whisper)                        │
│  • Word-level timestamps                                         │
│  • 95%+ accuracy with confidence scoring                         │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                     CLIP DETECTOR                                │
│  • Analyzes transcript + audio features                          │
│  • Scores segments based on:                                     │
│    - Speech prosody (energy, pitch, dynamics)                    │
│    - Viral keyword presence                                      │
│    - Sentiment shifts                                            │
│    - ML-based engagement prediction (embeddings)                 │
│  • Ranks and selects top N clips (default: 2 per episode)       │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                      VIDEO EDITOR                                │
│  • FFmpeg-based cutting                                          │
│  • Hardcoded white subtitles (burn-in with styling)             │
│  • Audio fade in/out                                             │
│  • Optional intro/outro branding                                 │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   CONTENT GENERATOR                              │
│  • GPT-4 powered caption + hashtag generation                    │
│  • Viral-optimized titles and descriptions                       │
│  • Engagement hooks for comments                                 │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                 THUMBNAIL GENERATOR                              │
│  • Extracts expressive frames                                    │
│  • Adds bold text overlays                                       │
│  • 1280x720 optimized for platforms                             │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   UPLOAD SCHEDULER                               │
│  • Queue management (persistent JSON)                            │
│  • Cron-based scheduling (2x daily)                             │
│  • YouTube Data API v3 upload                                    │
│  • Auto-comment with pinning                                     │
│  • Retry logic with exponential backoff                          │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PLATFORMS                                     │
│  YouTube Shorts • TikTok • Instagram Reels                       │
└─────────────────────────────────────────────────────────────────┘

                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│              MONITORING & LOGGING                                │
│  • Winston logger (file + console)                              │
│  • Slack/Email alerts on errors                                 │
│  • Web dashboard (Next.js)                                       │
│  • Upload queue tracking                                         │
└─────────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. File Watcher (`worker/modules/fileWatcher.js`)

**Purpose:** Monitors input sources for new podcast episodes

**Features:**
- Chokidar-based file system watching
- Supports multiple formats (MP4, MP3, MOV, WAV)
- Debounced file detection (waits for write completion)
- Duplicate prevention

**Triggers:** Emits `newFile` event when new episode detected

---

### 2. Transcription Engine (`worker/modules/transcription.js`)

**Purpose:** Converts audio to text with precise timestamps

**Options:**
- **OpenAI Whisper API** (recommended for cloud)
- **Local Whisper** (self-hosted option)

**Output:**
```json
{
  "text": "full transcript",
  "words": [
    {"word": "hello", "start": 0.5, "end": 0.8}
  ],
  "segments": [...],
  "confidence": 0.95
}
```

**Key Features:**
- Word-level timestamps for subtitle syncing
- Automatic audio extraction from video
- Confidence scoring with threshold filtering

---

### 3. Clip Detector (`worker/modules/clipDetector.js`)

**Purpose:** Identifies viral-worthy segments using multi-factor scoring

**Scoring Algorithm:**

| Factor | Weight | Description |
|--------|--------|-------------|
| Prosody | 30% | Speech energy, pitch variance, dynamic range |
| Keywords | 25% | Presence of viral trigger words |
| Sentiment | 20% | Emotional intensity, punctuation patterns |
| Engagement | 25% | ML-based virality prediction (embeddings) |

**Process:**
1. Generate candidate segments (sliding window)
2. Adjust to sentence boundaries
3. Score each segment
4. Rank and select top N

**Output:** Ranked list of clips with timestamps and transcripts

---

### 4. Video Editor (`worker/modules/videoEditor.js`)

**Purpose:** Creates polished clips with hardcoded subtitles

**Pipeline:**
1. **Cut:** Extract segment using FFmpeg
2. **Subtitles:** Generate SRT with styling
3. **Burn-in:** Hardcode subtitles using `subtitles` filter
4. **Polish:** Add audio fades

**Subtitle Styling (Hardcoded):**
- Font: Arial Bold, 48pt
- Color: White (#FFFFFF)
- Stroke: Black, 3px
- Position: Bottom-center with 80px margin
- Max 2 lines, 40 characters per line
- Auto line-break at phrase boundaries

**FFmpeg Command Example:**
```bash
ffmpeg -i input.mp4 \
  -vf "subtitles=subs.srt:force_style='FontName=Arial-Bold,FontSize=48,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=3,Bold=1,Alignment=2,MarginV=80'" \
  -c:a copy output.mp4
```

---

### 5. Content Generator (`worker/modules/contentGenerator.js`)

**Purpose:** Generate viral captions, hashtags, and titles using GPT-4

**GPT Prompt Template:**
```
Analyze this video clip transcript and generate viral short-form content:

TRANSCRIPT: "{clip_transcript}"
EPISODE CONTEXT: {episode_name}

Generate:
1. A 8-14 word caption that immediately hooks viewers
2. An optimized video title (under 80 characters)
3. 10 relevant hashtags for maximum discoverability
4. An engaging comment hook to boost engagement
5. Short thumbnail text (3-5 words)

Tone: viral, punchy, scroll-stopping
Focus on curiosity, emotion, and shareability.

Return as JSON.
```

**Output:**
```json
{
  "caption": "This ONE trick changed everything (nobody talks about it)",
  "title": "The Secret Strategy Everyone Misses",
  "hashtags": ["podcast", "viral", "mindset", "success", ...],
  "comment_hook": "🔥 What would YOU have done? Tell us below!",
  "thumbnail_text": "MIND BLOWN"
}
```

---

### 6. Thumbnail Generator (`worker/modules/thumbnailGenerator.js`)

**Purpose:** Create eye-catching thumbnails with text overlays

**Process:**
1. Extract middle frame from video (or most expressive via face detection)
2. Resize to 1280x720
3. Add semi-transparent overlay
4. Render bold uppercase text with stroke

**Styling:**
- Font: Arial Bold, 80pt
- Color: White with 5px black stroke
- Position: Bottom third with dark overlay
- Text wrapping for long captions

---

### 7. Upload Scheduler (`worker/modules/uploadScheduler.js`)

**Purpose:** Manage upload queue and post clips at scheduled times

**Features:**
- Persistent queue (JSON file)
- Cron-based scheduling (configurable times, default: 13:00, 21:00)
- YouTube Data API v3 integration
- OAuth 2.0 authentication
- Automatic thumbnail upload
- Comment posting and pinning
- Retry logic with exponential backoff

**YouTube Upload Flow:**
1. Upload video with metadata
2. Wait for processing
3. Upload custom thumbnail
4. Post engagement hook comment
5. Pin comment
6. Update queue status

**Rate Limiting:**
- Respects YouTube API quota (10,000 units/day)
- Configurable retry attempts (default: 3)
- Exponential backoff on failures

---

## Configuration

All settings in `config.yaml`:

```yaml
input:
  type: folder
  path: ./input

clip_detection:
  target_duration: 55
  clips_per_episode: 2

upload:
  schedule: ["13:00", "21:00"]

editing:
  subtitles:
    font: Arial-Bold
    size: 48
    color: white
```

Environment variables in `.env`:
```bash
OPENAI_API_KEY=sk-...
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
YOUTUBE_REFRESH_TOKEN=...
```

---

## Monitoring Dashboard

**Next.js Web UI** (`pages/index.js`)

Features:
- Real-time upload queue status
- Statistics (pending, uploaded, failed)
- Live log viewer
- Video links to published clips

API Endpoints:
- `/api/stats` - Queue statistics
- `/api/queue` - Recent queue items
- `/api/logs` - Recent log entries

---

## Deployment Options

### Option 1: VPS (Recommended for 24/7)

```bash
# Install dependencies
npm install

# Install FFmpeg
apt-get install ffmpeg

# Install Python + Whisper (if using local)
pip install openai-whisper

# Configure environment
cp .env.example .env
# Edit .env with API keys

# Start worker (background)
node worker/index.js &

# Start dashboard
npm run build
npm start
```

### Option 2: Docker

```dockerfile
FROM node:18
RUN apt-get update && apt-get install -y ffmpeg python3-pip
RUN pip3 install openai-whisper
WORKDIR /app
COPY . .
RUN npm install
CMD ["node", "worker/index.js"]
```

### Option 3: Serverless (AWS Lambda / Pipedream)

- Split pipeline into individual Lambda functions
- Use S3 for storage and SQS for queue
- Trigger via EventBridge for scheduling

### Option 4: n8n / Pipedream Workflow

- Visual workflow builder
- Connect modules as nodes
- Built-in scheduling and error handling

---

## Security Best Practices

1. **Never commit API keys** - Use environment variables
2. **Secure OAuth tokens** - Store refresh tokens in vault
3. **Validate inputs** - Check file types and sizes
4. **Rate limiting** - Respect API quotas
5. **Error handling** - Graceful degradation with retries
6. **Logging** - Sanitize logs (no sensitive data)

---

## Scalability Considerations

### Handling Multiple Channels

- Use separate config files per channel
- Run multiple worker instances
- Shared upload queue with channel ID

### High Volume Processing

- Implement job queue (Redis/BullMQ)
- Distribute transcription to worker pool
- Cache embeddings for engagement scoring
- Use CDN for asset delivery

### Cost Optimization

- Use local Whisper for transcription (save API costs)
- Batch embeddings calls
- Compress videos before upload
- Archive old clips to cold storage

---

## Error Handling & Recovery

### Retry Strategy

```javascript
maxRetries: 3
retryDelay: 5 seconds
exponentialBackoff: true
```

### Failure Scenarios

| Error | Handling |
|-------|----------|
| Transcription fails | Skip episode, alert admin |
| No clips found | Try lower threshold, fallback segments |
| Upload fails | Retry 3x, then mark failed |
| API quota exceeded | Queue for next day |
| Invalid video file | Skip and log error |

### Monitoring Alerts

- Slack/Email on critical errors
- Daily digest of processed episodes
- Weekly stats report

---

## Testing

### Unit Tests

```bash
npm test
```

Test coverage:
- File watcher detection
- Clip scoring algorithm
- Subtitle generation
- FFmpeg command construction

### Integration Tests

1. **End-to-end test:**
   - Place sample MP3 in input folder
   - Verify clip generation
   - Check queue addition (don't actually upload)

2. **YouTube API test:**
   - Test OAuth flow
   - Upload to private test channel
   - Verify comment posting

### Test Data

- Sample podcast: 5-minute MP3 with clear speech
- Expected outputs: 1-2 clips, 95%+ transcription accuracy
- Performance: <5 minutes total processing time

---

## Performance Benchmarks

| Task | Duration | Notes |
|------|----------|-------|
| Transcription (10 min audio) | 30-60s | OpenAI API |
| Clip detection | 10-20s | 100+ candidates |
| Video editing + subtitles | 30-60s | FFmpeg processing |
| Thumbnail generation | 2-5s | Frame extraction + overlay |
| Upload to YouTube | 20-40s | Depends on file size |
| **Total pipeline** | **2-4 min** | Per 10-min episode |

---

## API Rate Limits

### YouTube Data API v3

- **Quota:** 10,000 units/day
- **Upload video:** 1,600 units
- **Insert comment:** 50 units
- **Max uploads/day:** ~6 videos (with buffer)

### OpenAI API

- **Whisper:** $0.006/minute
- **GPT-4:** $0.03/1K tokens
- **Embeddings:** $0.0001/1K tokens
- **Est. cost per episode:** ~$0.15

---

## Maintenance

### Daily Tasks
- Check dashboard for failed uploads
- Monitor API quota usage
- Review log for errors

### Weekly Tasks
- Clear old archives
- Update viral keywords list
- Analyze upload performance

### Monthly Tasks
- Review costs and optimize
- Update ML models/embeddings
- Backup configuration and queue

---

## Future Enhancements

1. **Face detection** for thumbnail frame selection
2. **Multi-speaker diarization** for interview shows
3. **Auto-scheduling optimization** based on analytics
4. **TikTok/Instagram API integration**
5. **A/B testing for captions**
6. **Analytics integration** (track views, engagement)
7. **Music overlay** (royalty-free library)
8. **Animated subtitles** (karaoke style)
9. **Brand watermark** positioning
10. **Multi-language support**

---

## Support & Troubleshooting

### Common Issues

**FFmpeg not found:**
```bash
apt-get install ffmpeg  # Linux
brew install ffmpeg     # Mac
```

**Whisper API errors:**
- Check API key is valid
- Verify audio file < 25MB
- Try converting to MP3 first

**Upload failures:**
- Verify OAuth tokens are fresh
- Check YouTube channel permissions
- Ensure video meets platform guidelines

**No clips detected:**
- Lower confidence threshold
- Adjust scoring weights
- Check transcript quality

---

## License & Credits

This system uses:
- **FFmpeg** - Video processing (LGPL)
- **OpenAI Whisper** - Transcription (MIT)
- **YouTube Data API** - Uploads (Google ToS)
- **Node.js ecosystem** - Various (MIT/Apache)

Built for automated podcast clip production at scale.
