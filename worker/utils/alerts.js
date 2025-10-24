const axios = require('axios');

async function sendAlert(config, alertData) {
  const { type, message, error } = alertData;

  // Send to Slack if configured
  if (config.logging.slack_webhook) {
    try {
      await sendSlackAlert(config.logging.slack_webhook, type, message, error);
    } catch (err) {
      console.error('Failed to send Slack alert:', err.message);
    }
  }

  // Send email if configured
  if (config.logging.alert_email) {
    try {
      await sendEmailAlert(config.logging.alert_email, type, message, error);
    } catch (err) {
      console.error('Failed to send email alert:', err.message);
    }
  }
}

async function sendSlackAlert(webhookUrl, type, message, error) {
  const emoji = {
    error: '⚠️',
    critical: '🚨',
    success: '✅',
    info: 'ℹ️'
  }[type] || '📢';

  const color = {
    error: '#ff9800',
    critical: '#f44336',
    success: '#4caf50',
    info: '#2196f3'
  }[type] || '#9e9e9e';

  const payload = {
    text: `${emoji} Podcast Clipper Alert`,
    attachments: [
      {
        color: color,
        fields: [
          {
            title: 'Message',
            value: message,
            short: false
          }
        ],
        footer: 'Podcast Clipper Automation',
        ts: Math.floor(Date.now() / 1000)
      }
    ]
  };

  if (error) {
    payload.attachments[0].fields.push({
      title: 'Error',
      value: `\`\`\`${error}\`\`\``,
      short: false
    });
  }

  await axios.post(webhookUrl, payload);
}

async function sendEmailAlert(email, type, message, error) {
  // Placeholder for email integration
  // In production, integrate with SendGrid, AWS SES, or similar
  console.log(`Email alert would be sent to ${email}: ${message}`);
}

module.exports = {
  sendAlert
};
