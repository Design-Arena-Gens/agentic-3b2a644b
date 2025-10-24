const OpenAI = require('openai');

/**
 * Content Generator Module
 * Uses GPT-4 to generate viral captions, hashtags, and titles
 */
class ContentGenerator {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  async generate(transcript, episodeName) {
    const prompt = this.buildPrompt(transcript, episodeName);

    try {
      const response = await this.openai.chat.completions.create({
        model: this.config.content_generation.model,
        temperature: this.config.content_generation.temperature,
        messages: [
          {
            role: 'system',
            content: this.getSystemPrompt()
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        response_format: { type: 'json_object' }
      });

      const content = JSON.parse(response.choices[0].message.content);

      return {
        caption: content.caption,
        title: content.title,
        description: this.buildDescription(content, episodeName),
        hashtags: content.hashtags,
        comment_hook: content.comment_hook,
        thumbnail_text: content.thumbnail_text
      };

    } catch (error) {
      this.logger.error(`Content generation failed: ${error.message}`);
      throw error;
    }
  }

  getSystemPrompt() {
    const tone = this.config.content_generation.tone;

    return `You are an expert social media content creator specializing in short-form video content for YouTube Shorts, TikTok, and Instagram Reels.

Your task is to analyze video clip transcripts and generate highly engaging, viral-worthy content that maximizes views, engagement, and shares.

Key principles:
- Short-form audiences have 2-3 second attention spans
- Hooks must create curiosity or emotional response immediately
- Use punchy, conversational language (not formal)
- Leverage pattern interrupts and unexpected angles
- Tap into emotions: surprise, curiosity, humor, shock, inspiration
- Make content shareable and relatable

Tone: ${tone}

Return your response as JSON with these fields:
{
  "caption": "8-14 word punchy caption that hooks viewers",
  "title": "Compelling video title optimized for platform algorithms",
  "hashtags": ["hashtag1", "hashtag2", ...] (10 relevant hashtags without # symbol),
  "comment_hook": "One engaging question or statement for pinned comment",
  "thumbnail_text": "3-5 word text overlay for thumbnail (if applicable)"
}`;
  }

  buildPrompt(transcript, episodeName) {
    const captionLength = this.config.content_generation.caption_length;
    const numHashtags = this.config.content_generation.num_hashtags;

    return `Analyze this video clip transcript and generate viral short-form content:

TRANSCRIPT:
"${transcript}"

EPISODE CONTEXT:
${episodeName}

Generate:
1. A ${captionLength} word caption that immediately hooks viewers
2. An optimized video title (under 80 characters)
3. ${numHashtags} relevant hashtags for maximum discoverability
4. An engaging comment hook to boost engagement
5. Short thumbnail text (3-5 words)

Make the caption punchy, curiosity-driven, and scroll-stopping.
Focus on the most interesting or surprising aspect of the clip.

Return as JSON.`;
  }

  buildDescription(content, episodeName) {
    const hashtags = content.hashtags.map(h => `#${h}`).join(' ');

    return `${content.caption}

${hashtags}

---
From: ${episodeName}

🔥 Follow for more clips!
📺 Full episode: [LINK]

${content.comment_hook}`;
  }

  // Fallback templates if API fails
  getFallbackContent(transcript) {
    return {
      caption: transcript.slice(0, 50) + '...',
      title: 'Podcast Highlight',
      description: transcript,
      hashtags: ['podcast', 'viral', 'clips', 'shorts', 'trending', 'fyp'],
      comment_hook: '🔥 What do you think? Comment below!',
      thumbnail_text: 'WATCH THIS'
    };
  }
}

module.exports = ContentGenerator;
