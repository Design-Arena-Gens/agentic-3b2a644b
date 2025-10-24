# 🎬 Podcast Clipper Automation

**Transform long-form podcasts into viral short-form clips automatically.**

A production-grade, end-to-end automation system that converts podcast episodes into ready-to-post YouTube Shorts, TikTok, and Reels clips with:

- ✅ AI-powered highlight detection (Opus.ai-style)
- ✅ Hardcoded white subtitles
- ✅ Viral captions and hashtags (GPT-4)
- ✅ Automated uploads (2x daily scheduled)
- ✅ Engagement hook comments (auto-pinned)
- ✅ 24/7 hands-free operation

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Install FFmpeg
brew install ffmpeg  # Mac
# or
sudo apt-get install ffmpeg  # Linux

# 3. Configure environment
cp .env.example .env
# Add your API keys to .env

# 4. Setup YouTube OAuth
node scripts/setup-youtube-auth.js

# 5. Test the pipeline
node scripts/test-pipeline.js path/to/sample-podcast.mp3

# 6. Start the worker
node worker/index.js

# 7. (Optional) Start web dashboard
npm run dev
# Visit http://localhost:3000
```

---

## 📋 Features

### 🎯 Intelligent Clip Detection

Analyzes episodes using multi-factor scoring:
- **Speech Prosody** (30%): Energy, pitch variance, dynamic range
- **Viral Keywords** (25%): "never", "what if", "shocking", etc.
- **Sentiment Shifts** (20%): Emotional intensity detection
- **ML Engagement** (25%): Embeddings-based virality prediction

### ✂️ Professional Video Editing

- Precise segment cutting with sentence boundary detection
- **Hardcoded subtitles:**
  - White bold text with black stroke
  - Bottom-center positioning
  - 2 lines max, auto line-break
  - Perfectly synced word-level timing
- Audio fade in/out
- Optional intro/outro branding

### ✍️ Viral Content Generation (GPT-4)

- 8-14 word punchy captions
- 10 relevant hashtags
- Optimized titles
- Engagement hook comments
- Thumbnail text overlays

### 📤 Automated Upload Pipeline

- Scheduled uploads (default: 1:00 PM, 9:00 PM)
- YouTube Data API v3 integration
- Custom thumbnail upload
- Auto-comment with pinning
- Retry logic with exponential backoff
- Queue persistence

### 📊 Monitoring Dashboard

- Real-time upload queue status
- Statistics (pending, uploaded, failed)
- Live log viewer
- Direct video links

---

## 🏗️ Architecture

```
Input → Transcription → Clip Detection → Video Edit → Content Gen → Thumbnail → Upload
        (Whisper)       (AI Scoring)      (FFmpeg)     (GPT-4)      (Sharp)     (YouTube)
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed system design.

---

## 📦 Tech Stack

- **Transcription:** OpenAI Whisper API
- **Clip Detection:** Custom scoring (librosa, embeddings)
- **Video Editing:** FFmpeg, fluent-ffmpeg
- **Content Gen:** GPT-4 API
- **Thumbnails:** Sharp, Canvas
- **Upload:** YouTube Data API v3
- **Orchestration:** Node.js, node-cron
- **Monitoring:** Winston, Next.js dashboard

---

## ⚙️ Configuration

All settings in `config.yaml`:

```yaml
clip_detection:
  target_duration: 55  # seconds
  clips_per_episode: 2

editing:
  subtitles:
    font: "Arial-Bold"
    size: 48
    color: "white"
    stroke_color: "black"
    stroke_width: 3

upload:
  schedule: ["13:00", "21:00"]
  platforms: ["youtube"]
```

Environment variables in `.env`:

```bash
OPENAI_API_KEY=sk-...
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
YOUTUBE_REFRESH_TOKEN=...
```

---

## 📖 Documentation

- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System design and component details
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - Production deployment guide
- **[config.yaml](./config.yaml)** - Full configuration reference

---

## 🧪 Testing

Test the entire pipeline without uploading:

```bash
node scripts/test-pipeline.js path/to/test-audio.mp3
```

Output:
- `test-output/transcript.json` - Transcription with timestamps
- `test-output/test-clip.mp4` - Video with hardcoded subtitles
- `test-output/thumbnail.jpg` - Generated thumbnail
- `test-output/content.json` - Caption and hashtags

---

## 🚢 Deployment Options

### Option 1: VPS (Recommended)

```bash
# Ubuntu 22.04
ssh root@your-server

# Install dependencies
apt-get update
apt-get install -y nodejs npm ffmpeg
npm install -g pm2

# Deploy
git clone <repo-url> podcast-clipper
cd podcast-clipper
npm install
cp .env.example .env
# Configure .env

# Start with PM2
pm2 start worker/index.js --name clipper
pm2 startup
pm2 save
```

### Option 2: Docker

```bash
docker-compose up -d
```

### Option 3: AWS Lambda (Serverless)

See [DEPLOYMENT.md](./DEPLOYMENT.md#option-3-aws-deployment-serverless)

### Option 4: Pipedream / n8n (No-code)

See [DEPLOYMENT.md](./DEPLOYMENT.md#option-4-pipedream-workflow)

---

## 📊 Performance

| Task | Duration |
|------|----------|
| Transcription (10 min audio) | 30-60s |
| Clip detection | 10-20s |
| Video editing + subtitles | 30-60s |
| Content generation | 3-5s |
| Thumbnail | 2-5s |
| Upload | 20-40s |
| **Total pipeline** | **2-4 min** |

---

## 💰 Cost Estimation

### Per 100 episodes/month:

| Service | Cost |
|---------|------|
| OpenAI Whisper | $6/mo |
| GPT-4 | $2/mo |
| VPS (2GB) | $12/mo |
| Storage | $2/mo |
| YouTube API | Free |
| **Total** | **~$22/mo** |

**Cost savings:**
- Use local Whisper: **-$6/mo**
- Use GPT-3.5: **-$1.50/mo**
- Self-host: **-$12/mo**

---

## 🎯 Use Cases

- **Podcast creators** - Automate clip generation for promotion
- **Content agencies** - Scale short-form content production
- **Media companies** - Repurpose long-form into vertical video
- **Influencers** - Maximize reach across platforms
- **Educators** - Extract key teaching moments

---

## 🔒 Security

- Never commit API keys (use `.env`)
- OAuth refresh tokens in environment variables
- Secure YouTube API credentials
- Input validation on file uploads
- Rate limiting and quota management

---

## 🛠️ Troubleshooting

### FFmpeg not found
```bash
which ffmpeg  # Check installation
brew install ffmpeg  # Mac
apt-get install ffmpeg  # Linux
```

### Transcription fails
- Check OpenAI API key
- Verify audio file < 25MB
- Try converting to MP3 first

### Upload fails
- Verify YouTube OAuth tokens
- Check API quota (10,000 units/day)
- Ensure video meets platform guidelines

### No clips detected
- Lower `min_confidence` in config
- Adjust scoring weights
- Check transcript quality

---

## 📈 Roadmap

- [ ] TikTok/Instagram API integration
- [ ] Face detection for thumbnails
- [ ] Multi-speaker diarization
- [ ] A/B testing for captions
- [ ] Analytics dashboard
- [ ] Music overlay (royalty-free)
- [ ] Animated subtitles (karaoke style)
- [ ] Multi-language support
- [ ] Auto-scheduling optimization

---

## 🤝 Contributing

Contributions welcome! Areas for improvement:
- Additional transcription engines (Deepgram, AssemblyAI)
- Platform integrations (TikTok, Instagram, Twitter)
- Enhanced clip scoring algorithms
- UI/UX improvements for dashboard
- Performance optimizations

---

## 📄 License

MIT License - See LICENSE file for details

---

## 🙏 Acknowledgments

Built with:
- **FFmpeg** - Video processing
- **OpenAI Whisper** - Transcription
- **YouTube Data API** - Uploads
- **Node.js ecosystem** - Various packages

Inspired by Opus.ai and other clip automation tools.

---

## 📞 Support

For issues and questions:
- Create an issue on GitHub
- Check [DEPLOYMENT.md](./DEPLOYMENT.md) troubleshooting section
- Review [ARCHITECTURE.md](./ARCHITECTURE.md) for technical details

---

## 🎉 Get Started

```bash
git clone <repo-url>
cd podcast-clipper-automation
npm install
cp .env.example .env
# Configure .env
node scripts/setup-youtube-auth.js
node worker/index.js
```

**Happy clipping! 🚀**

---

**Built for creators who want to maximize reach on short-form platforms without spending hours manually editing clips.**
