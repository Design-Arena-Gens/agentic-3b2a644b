import fs from 'fs';
import path from 'path';

export default function handler(req, res) {
  try {
    const queuePath = path.join(process.cwd(), 'output', 'upload_queue.json');

    if (!fs.existsSync(queuePath)) {
      return res.json({ pending: 0, uploaded: 0, failed: 0, total: 0 });
    }

    const queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));

    const stats = {
      pending: queue.filter(item => item.status === 'pending').length,
      uploaded: queue.filter(item => item.status === 'uploaded').length,
      failed: queue.filter(item => item.status === 'failed').length,
      total: queue.length
    };

    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
