import fs from 'fs';
import path from 'path';

export default function handler(req, res) {
  try {
    const queuePath = path.join(process.cwd(), 'output', 'upload_queue.json');

    if (!fs.existsSync(queuePath)) {
      return res.json([]);
    }

    const queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));

    // Return last 20 items
    res.json(queue.slice(-20).reverse());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
