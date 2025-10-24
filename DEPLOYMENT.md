# Deployment Guide - Podcast Clipper Automation

This guide covers multiple deployment options for running the podcast clipper automation 24/7.

---

## Prerequisites

### Required

- **Node.js** 18+ (`node --version`)
- **FFmpeg** (`ffmpeg -version`)
- **OpenAI API Key** (for Whisper + GPT-4)
- **YouTube API Credentials** (OAuth 2.0)

### Optional

- **Python 3.8+** (for local Whisper)
- **Docker** (containerized deployment)
- **Cloud account** (AWS/GCP/Vercel)

---

## Quick Start (Local Development)

```bash
# 1. Clone/download the project
cd podcast-clipper-automation

# 2. Install dependencies
npm install

# 3. Install FFmpeg
# Mac:
brew install ffmpeg

# Ubuntu/Debian:
sudo apt-get update && sudo apt-get install -y ffmpeg

# Windows:
# Download from https://ffmpeg.org/download.html

# 4. Configure environment variables
cp .env.example .env
# Edit .env with your API keys

# 5. Create input/output directories
mkdir -p input output temp archive logs

# 6. Start the worker
node worker/index.js

# 7. (Optional) Start web dashboard
npm run dev
# Visit http://localhost:3000
```

---

## Option 1: VPS Deployment (DigitalOcean, Linode, AWS EC2)

**Best for:** 24/7 operation, full control, cost-effective

### Step 1: Provision Server

```bash
# Ubuntu 22.04 LTS
# Minimum: 2GB RAM, 2 CPU cores, 20GB storage

ssh root@your-server-ip
```

### Step 2: Install Dependencies

```bash
# Update system
apt-get update && apt-get upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt-get install -y nodejs

# Install FFmpeg
apt-get install -y ffmpeg

# Install Git
apt-get install -y git

# Install PM2 (process manager)
npm install -g pm2

# Optional: Install Python + Whisper (for local transcription)
apt-get install -y python3 python3-pip
pip3 install openai-whisper
```

### Step 3: Deploy Application

```bash
# Clone repository
cd /opt
git clone <your-repo-url> podcast-clipper
cd podcast-clipper

# Install dependencies
npm install

# Configure environment
cp .env.example .env
nano .env
# Add your API keys

# Create directories
mkdir -p input output temp archive logs
```

### Step 4: Configure YouTube OAuth

```bash
# Run OAuth setup script
node scripts/setup-youtube-auth.js

# This will:
# 1. Open browser to Google OAuth
# 2. Grant permissions
# 3. Save refresh token to .env
```

### Step 5: Start with PM2

```bash
# Start worker
pm2 start worker/index.js --name podcast-clipper

# Start dashboard
pm2 start npm --name dashboard -- start

# Save PM2 config
pm2 save

# Setup auto-restart on server reboot
pm2 startup
# Run the command it outputs

# Monitor logs
pm2 logs podcast-clipper
```

### Step 6: Setup Nginx (Optional - for dashboard)

```bash
# Install Nginx
apt-get install -y nginx

# Configure reverse proxy
cat > /etc/nginx/sites-available/podcast-clipper << 'EOF'
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

# Enable site
ln -s /etc/nginx/sites-available/podcast-clipper /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx

# Setup SSL with Let's Encrypt
apt-get install -y certbot python3-certbot-nginx
certbot --nginx -d your-domain.com
```

---

## Option 2: Docker Deployment

**Best for:** Portability, consistency, easy updates

### Dockerfile

```dockerfile
FROM node:18-slim

# Install FFmpeg
RUN apt-get update && apt-get install -y \
    ffmpeg \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Optional: Install Whisper locally
RUN pip3 install openai-whisper

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application
COPY . .

# Create directories
RUN mkdir -p input output temp archive logs

# Expose dashboard port
EXPOSE 3000

# Start worker
CMD ["node", "worker/index.js"]
```

### docker-compose.yml

```yaml
version: '3.8'

services:
  clipper-worker:
    build: .
    container_name: podcast-clipper-worker
    restart: unless-stopped
    env_file: .env
    volumes:
      - ./input:/app/input
      - ./output:/app/output
      - ./temp:/app/temp
      - ./archive:/app/archive
      - ./logs:/app/logs
      - ./config.yaml:/app/config.yaml
    networks:
      - clipper-net

  clipper-dashboard:
    build: .
    container_name: podcast-clipper-dashboard
    restart: unless-stopped
    command: npm start
    env_file: .env
    ports:
      - "3000:3000"
    volumes:
      - ./output:/app/output
      - ./logs:/app/logs
    depends_on:
      - clipper-worker
    networks:
      - clipper-net

networks:
  clipper-net:
    driver: bridge
```

### Deploy with Docker

```bash
# Build and start
docker-compose up -d

# View logs
docker-compose logs -f clipper-worker

# Stop
docker-compose down

# Update
git pull
docker-compose up -d --build
```

---

## Option 3: AWS Deployment (Serverless)

**Best for:** Scalability, pay-per-use, managed infrastructure

### Architecture

```
S3 (input) → Lambda (transcribe) → Lambda (clip detect)
→ Lambda (edit) → Lambda (upload) → EventBridge (schedule)
```

### Setup

1. **Create S3 Buckets:**
   - `podcast-input`
   - `podcast-output`
   - `podcast-temp`

2. **Create Lambda Functions:**

```javascript
// lambda/transcribe.js
exports.handler = async (event) => {
  const s3Key = event.Records[0].s3.object.key;
  // Download from S3
  // Transcribe with Whisper
  // Save transcript to S3
  // Trigger next Lambda
};
```

3. **Deploy with SAM/Serverless Framework:**

```yaml
# serverless.yml
service: podcast-clipper

provider:
  name: aws
  runtime: nodejs18.x
  region: us-east-1

functions:
  transcribe:
    handler: lambda/transcribe.handler
    events:
      - s3:
          bucket: podcast-input
          event: s3:ObjectCreated:*
    timeout: 300
    memorySize: 3008

  clipDetect:
    handler: lambda/clipDetect.handler
    timeout: 60

  videoEdit:
    handler: lambda/videoEdit.handler
    timeout: 300
    layers:
      - arn:aws:lambda:us-east-1:123456789:layer:ffmpeg

  upload:
    handler: lambda/upload.handler
    timeout: 120
    events:
      - schedule: cron(0 13 * * ? *)
      - schedule: cron(0 21 * * ? *)
```

Deploy:
```bash
serverless deploy
```

---

## Option 4: Pipedream Workflow

**Best for:** No-code integration, rapid prototyping

### Setup

1. Go to https://pipedream.com
2. Create new workflow
3. Add steps:

```javascript
// Step 1: Trigger - Webhook or Google Drive watch
export default defineComponent({
  async run({ steps, $ }) {
    // New file detected
    return steps.trigger.event.body
  }
})

// Step 2: Transcribe with OpenAI
import { axios } from "@pipedream/platform"
export default defineComponent({
  async run({ steps, $ }) {
    // Call Whisper API
  }
})

// Step 3: Detect clips
// Step 4: Edit video (call external API)
// Step 5: Upload to YouTube
// Step 6: Post comment
```

---

## Option 5: n8n Workflow

**Best for:** Self-hosted automation, visual workflow

### Setup

```bash
# Install n8n
npm install -g n8n

# Start n8n
n8n start

# Visit http://localhost:5678
```

### Create Workflow

1. **Trigger Node:** Folder Watch (Chokidar)
2. **HTTP Request:** OpenAI Whisper API
3. **Function Node:** Clip detection logic
4. **Execute Command:** FFmpeg video editing
5. **HTTP Request:** GPT-4 content generation
6. **Google YouTube Node:** Upload video
7. **Cron Node:** Schedule triggers

---

## YouTube OAuth Setup

### Step 1: Create Google Cloud Project

1. Go to https://console.cloud.google.com
2. Create new project: "Podcast Clipper"
3. Enable **YouTube Data API v3**

### Step 2: Create OAuth Credentials

1. Go to **APIs & Services > Credentials**
2. Click **Create Credentials > OAuth client ID**
3. Application type: **Web application**
4. Authorized redirect URIs:
   - `http://localhost:3000/oauth2callback`
   - `https://your-domain.com/oauth2callback`
5. Save **Client ID** and **Client Secret**

### Step 3: Obtain Refresh Token

Run the OAuth setup script:

```javascript
// scripts/setup-youtube-auth.js
const { google } = require('googleapis');
const http = require('http');
const url = require('url');
const open = require('open');

const oauth2Client = new google.auth.OAuth2(
  process.env.YOUTUBE_CLIENT_ID,
  process.env.YOUTUBE_CLIENT_SECRET,
  'http://localhost:3000/oauth2callback'
);

const scopes = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl'
];

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: scopes
});

console.log('Authorize this app by visiting:', authUrl);
open(authUrl);

// Create server to receive callback
const server = http.createServer(async (req, res) => {
  if (req.url.indexOf('/oauth2callback') > -1) {
    const qs = new url.URL(req.url, 'http://localhost:3000').searchParams;
    const code = qs.get('code');

    const { tokens } = await oauth2Client.getToken(code);

    console.log('\nAdd this to your .env file:');
    console.log(`YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}`);

    res.end('Authentication successful! You can close this window.');
    server.close();
  }
}).listen(3000);
```

Run it:
```bash
node scripts/setup-youtube-auth.js
```

Copy the refresh token to `.env`.

---

## Monitoring & Alerts

### Slack Webhook Setup

1. Go to https://api.slack.com/apps
2. Create new app
3. Enable **Incoming Webhooks**
4. Add webhook to channel
5. Copy webhook URL to `.env`:

```bash
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/WEBHOOK/URL
```

### Email Alerts (SendGrid)

```bash
npm install @sendgrid/mail
```

```javascript
// worker/utils/alerts.js
const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

async function sendEmailAlert(email, type, message, error) {
  await sgMail.send({
    to: email,
    from: 'alerts@yourdomain.com',
    subject: `[Podcast Clipper] ${type.toUpperCase()}`,
    text: `${message}\n\n${error || ''}`
  });
}
```

---

## Backup & Recovery

### Automated Backups

```bash
# Backup script (backup.sh)
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
tar -czf backup_$DATE.tar.gz \
  config.yaml \
  .env \
  output/upload_queue.json \
  logs/

# Upload to S3
aws s3 cp backup_$DATE.tar.gz s3://your-backup-bucket/

# Keep only last 7 days
find . -name "backup_*.tar.gz" -mtime +7 -delete
```

Add to crontab:
```bash
# Daily backup at 2 AM
0 2 * * * /opt/podcast-clipper/backup.sh
```

---

## Scaling Considerations

### Multiple Channels

```bash
# Create separate configs
cp config.yaml config-channel1.yaml
cp config.yaml config-channel2.yaml

# Run multiple workers
pm2 start worker/index.js --name channel1 -- --config config-channel1.yaml
pm2 start worker/index.js --name channel2 -- --config config-channel2.yaml
```

### Processing Queue (Redis)

For high volume, replace JSON queue with Redis:

```bash
npm install redis bull
```

```javascript
// worker/queue/processor.js
const Queue = require('bull');
const clipQueue = new Queue('clips', 'redis://127.0.0.1:6379');

clipQueue.process(async (job) => {
  // Process clip
});

clipQueue.add({ clipData: {...} });
```

---

## Troubleshooting

### Issue: Worker crashes randomly

**Solution:**
```bash
# Add error handling
pm2 start worker/index.js --max-restarts 10 --restart-delay 5000

# Check logs
pm2 logs podcast-clipper --lines 100
```

### Issue: FFmpeg not found

**Solution:**
```bash
which ffmpeg
# If not found:
apt-get install ffmpeg
# Or specify path in code:
ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');
```

### Issue: YouTube quota exceeded

**Solution:**
- Wait until next day (quota resets at midnight PT)
- Request quota increase from Google
- Reduce uploads per day in config

### Issue: Transcription timeout

**Solution:**
```bash
# Increase timeout
config.transcription.timeout = 600  # 10 minutes

# Or use local Whisper for faster processing
config.transcription.engine = 'whisper-local'
```

---

## Performance Optimization

### 1. Use Local Whisper (Save API costs)

```bash
pip install openai-whisper

# In config.yaml:
transcription:
  engine: 'whisper-local'
  model: 'base'  # faster, or 'medium' for accuracy
```

### 2. Parallel Processing

```javascript
// Process multiple episodes concurrently
const episodes = [...];
await Promise.all(episodes.map(ep => processEpisode(ep)));
```

### 3. Cache Embeddings

```javascript
// Cache engagement model embeddings
const cache = new Map();
if (cache.has(text)) {
  return cache.get(text);
}
```

### 4. Compress Videos

```javascript
// Add compression to FFmpeg
.outputOptions([
  '-c:v libx264',
  '-preset fast',
  '-crf 28',  // Higher = smaller file
  '-c:a aac',
  '-b:a 96k'  // Lower audio bitrate
])
```

---

## Cost Estimation

### Monthly Costs (100 episodes/month)

| Service | Cost |
|---------|------|
| VPS (2GB RAM) | $12/mo |
| OpenAI Whisper (1000 min) | $6/mo |
| OpenAI GPT-4 (200 clips) | $2/mo |
| YouTube API | Free |
| Storage (50GB) | $2/mo |
| **Total** | **~$22/mo** |

### Cost Optimization Tips

1. Use local Whisper: **Save $6/mo**
2. Use cheaper GPT-3.5: **Save $1.50/mo**
3. Self-host on home server: **Save $12/mo**

---

## Maintenance Checklist

### Daily
- [ ] Check dashboard for failed uploads
- [ ] Monitor error logs
- [ ] Verify scheduled uploads executed

### Weekly
- [ ] Review clip quality
- [ ] Update viral keywords
- [ ] Clean temp directory
- [ ] Check API quota usage

### Monthly
- [ ] Rotate logs
- [ ] Archive old episodes
- [ ] Update dependencies (`npm update`)
- [ ] Review analytics
- [ ] Backup configuration

---

## Support Resources

- **FFmpeg Docs:** https://ffmpeg.org/documentation.html
- **YouTube API:** https://developers.google.com/youtube/v3
- **OpenAI API:** https://platform.openai.com/docs
- **PM2 Docs:** https://pm2.keymetrics.io/docs

---

## Next Steps

1. Deploy to production server
2. Configure YouTube OAuth
3. Add sample episode to input folder
4. Monitor first full pipeline run
5. Adjust config based on results
6. Set up monitoring alerts
7. Schedule regular maintenance

**Your automation is ready to run 24/7!** 🚀
