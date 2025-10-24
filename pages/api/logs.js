import fs from 'fs';
import path from 'path';

export default function handler(req, res) {
  try {
    const logPath = path.join(process.cwd(), 'logs', 'clipper.log');

    if (!fs.existsSync(logPath)) {
      return res.json([]);
    }

    const logContent = fs.readFileSync(logPath, 'utf8');
    const lines = logContent.split('\n').filter(line => line.trim());

    // Parse log lines
    const logs = lines.slice(-50).reverse().map(line => {
      const match = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \[(\w+)\]: (.+)$/);

      if (match) {
        return {
          timestamp: match[1],
          level: match[2].toLowerCase(),
          message: match[3]
        };
      }

      return {
        timestamp: '',
        level: 'info',
        message: line
      };
    });

    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
