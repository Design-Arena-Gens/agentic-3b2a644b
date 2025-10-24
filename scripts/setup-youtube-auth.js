#!/usr/bin/env node

/**
 * YouTube OAuth Setup Script
 *
 * This script helps you obtain a YouTube API refresh token
 * for automated video uploads.
 *
 * Usage: node scripts/setup-youtube-auth.js
 */

require('dotenv').config();
const { google } = require('googleapis');
const http = require('http');
const url = require('url');
const open = require('open');
const fs = require('fs');
const path = require('path');

// Check for required environment variables
if (!process.env.YOUTUBE_CLIENT_ID || !process.env.YOUTUBE_CLIENT_SECRET) {
  console.error('❌ Missing YouTube credentials in .env file');
  console.error('\nPlease add:');
  console.error('YOUTUBE_CLIENT_ID=your-client-id');
  console.error('YOUTUBE_CLIENT_SECRET=your-client-secret');
  console.error('\nGet credentials from: https://console.cloud.google.com');
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(
  process.env.YOUTUBE_CLIENT_ID,
  process.env.YOUTUBE_CLIENT_SECRET,
  'http://localhost:3000/oauth2callback'
);

// Required scopes for upload and comment features
const scopes = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/youtube'
];

async function main() {
  console.log('\n🎥 YouTube API OAuth Setup\n');
  console.log('This will open a browser window for you to authorize the app.\n');

  // Generate auth URL
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent' // Force consent screen to get refresh token
  });

  console.log('📝 Authorization URL:');
  console.log(authUrl);
  console.log('\n🌐 Opening browser...\n');

  // Open browser
  await open(authUrl);

  // Create temporary server to receive callback
  const server = http.createServer(async (req, res) => {
    if (req.url.indexOf('/oauth2callback') > -1) {
      const qs = new url.URL(req.url, 'http://localhost:3000').searchParams;
      const code = qs.get('code');

      if (!code) {
        res.end('❌ Authorization failed. No code received.');
        server.close();
        return;
      }

      console.log('✅ Authorization code received!');
      console.log('🔄 Exchanging code for tokens...\n');

      try {
        const { tokens } = await oauth2Client.getToken(code);

        if (!tokens.refresh_token) {
          console.error('❌ No refresh token received.');
          console.error('Try revoking app access and running this script again.');
          console.error('Revoke at: https://myaccount.google.com/permissions');
          res.end('❌ Failed to get refresh token. Check console for details.');
          server.close();
          return;
        }

        console.log('✅ Tokens received!\n');

        // Update .env file
        const envPath = path.join(__dirname, '..', '.env');
        let envContent = fs.existsSync(envPath)
          ? fs.readFileSync(envPath, 'utf8')
          : '';

        // Remove existing YOUTUBE_REFRESH_TOKEN if present
        envContent = envContent.split('\n')
          .filter(line => !line.startsWith('YOUTUBE_REFRESH_TOKEN='))
          .join('\n');

        // Add new refresh token
        envContent += `\nYOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}\n`;

        fs.writeFileSync(envPath, envContent);

        console.log('✅ Refresh token saved to .env file');
        console.log('\n📋 Your credentials:');
        console.log('─────────────────────────────────────────');
        console.log(`Refresh Token: ${tokens.refresh_token.substring(0, 20)}...`);
        console.log('─────────────────────────────────────────\n');
        console.log('✅ Setup complete! You can now upload videos to YouTube.\n');
        console.log('🚀 Start the worker with: node worker/index.js\n');

        res.end(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>YouTube OAuth Success</title>
              <style>
                body {
                  font-family: Arial, sans-serif;
                  display: flex;
                  justify-content: center;
                  align-items: center;
                  height: 100vh;
                  margin: 0;
                  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                }
                .card {
                  background: white;
                  padding: 40px;
                  border-radius: 10px;
                  box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                  text-align: center;
                  max-width: 500px;
                }
                h1 { color: #4caf50; margin: 0 0 20px 0; }
                p { color: #666; line-height: 1.6; }
                .emoji { font-size: 3em; }
              </style>
            </head>
            <body>
              <div class="card">
                <div class="emoji">✅</div>
                <h1>Authorization Successful!</h1>
                <p>Your YouTube API refresh token has been saved.</p>
                <p>You can now close this window and return to the terminal.</p>
                <p style="font-size: 0.9em; color: #999; margin-top: 20px;">
                  The podcast clipper is ready to upload videos to your channel.
                </p>
              </div>
            </body>
          </html>
        `);

        setTimeout(() => {
          server.close();
          process.exit(0);
        }, 1000);

      } catch (error) {
        console.error('❌ Error exchanging code for tokens:', error.message);
        res.end('❌ Authentication failed. Check console for details.');
        server.close();
        process.exit(1);
      }
    }
  });

  server.listen(3000, () => {
    console.log('🔧 Temporary server running on http://localhost:3000');
    console.log('⏳ Waiting for authorization...\n');
  });

  // Timeout after 5 minutes
  setTimeout(() => {
    console.log('\n⏱️  Timeout: No authorization received after 5 minutes');
    server.close();
    process.exit(1);
  }, 5 * 60 * 1000);
}

// Handle errors
process.on('uncaughtException', (error) => {
  console.error('\n❌ Error:', error.message);
  process.exit(1);
});

// Run
main().catch(error => {
  console.error('\n❌ Setup failed:', error.message);
  process.exit(1);
});
