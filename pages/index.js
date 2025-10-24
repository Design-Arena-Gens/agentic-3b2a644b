import { useState, useEffect } from 'react';
import Head from 'next/head';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [queue, setQueue] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  async function fetchData() {
    try {
      const [statsRes, queueRes, logsRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/queue'),
        fetch('/api/logs')
      ]);

      setStats(await statsRes.json());
      setQueue(await queueRes.json());
      setLogs(await logsRes.json());
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="loading">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Podcast Clipper Dashboard</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="container">
        <header>
          <h1>🎬 Podcast Clipper Automation</h1>
          <p className="subtitle">Automated short-form video pipeline</p>
        </header>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">{stats?.pending || 0}</div>
            <div className="stat-label">Pending Uploads</div>
          </div>
          <div className="stat-card success">
            <div className="stat-value">{stats?.uploaded || 0}</div>
            <div className="stat-label">Uploaded</div>
          </div>
          <div className="stat-card error">
            <div className="stat-value">{stats?.failed || 0}</div>
            <div className="stat-label">Failed</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats?.total || 0}</div>
            <div className="stat-label">Total Processed</div>
          </div>
        </div>

        <div className="section">
          <h2>📤 Upload Queue</h2>
          <div className="table-container">
            {queue.length === 0 ? (
              <p className="empty-state">No clips in queue</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Episode</th>
                    <th>Status</th>
                    <th>Added</th>
                    <th>Link</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.title}</td>
                      <td>{item.episodeName}</td>
                      <td>
                        <span className={`badge badge-${item.status}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>{new Date(item.addedAt).toLocaleString()}</td>
                      <td>
                        {item.url ? (
                          <a href={item.url} target="_blank" rel="noopener noreferrer">
                            View
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="section">
          <h2>📋 Recent Logs</h2>
          <div className="logs-container">
            {logs.map((log, idx) => (
              <div key={idx} className={`log-entry log-${log.level}`}>
                <span className="log-time">{log.timestamp}</span>
                <span className="log-level">[{log.level.toUpperCase()}]</span>
                <span className="log-message">{log.message}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style jsx>{`
        .container {
          max-width: 1200px;
          margin: 0 auto;
          padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        }

        header {
          text-align: center;
          margin-bottom: 40px;
        }

        h1 {
          font-size: 2.5em;
          margin: 0 0 10px 0;
          color: #333;
        }

        .subtitle {
          color: #666;
          font-size: 1.1em;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
          margin-bottom: 40px;
        }

        .stat-card {
          background: white;
          border-radius: 8px;
          padding: 24px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          text-align: center;
        }

        .stat-card.success {
          border-left: 4px solid #4caf50;
        }

        .stat-card.error {
          border-left: 4px solid #f44336;
        }

        .stat-value {
          font-size: 2.5em;
          font-weight: bold;
          color: #333;
        }

        .stat-label {
          color: #666;
          margin-top: 8px;
        }

        .section {
          background: white;
          border-radius: 8px;
          padding: 24px;
          margin-bottom: 24px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }

        h2 {
          margin-top: 0;
          color: #333;
        }

        .table-container {
          overflow-x: auto;
        }

        table {
          width: 100%;
          border-collapse: collapse;
        }

        th {
          text-align: left;
          padding: 12px;
          border-bottom: 2px solid #ddd;
          color: #666;
          font-weight: 600;
        }

        td {
          padding: 12px;
          border-bottom: 1px solid #eee;
        }

        .badge {
          display: inline-block;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 0.85em;
          font-weight: 600;
        }

        .badge-pending {
          background: #fff3cd;
          color: #856404;
        }

        .badge-uploaded {
          background: #d4edda;
          color: #155724;
        }

        .badge-failed {
          background: #f8d7da;
          color: #721c24;
        }

        .logs-container {
          max-height: 400px;
          overflow-y: auto;
          background: #f5f5f5;
          border-radius: 4px;
          padding: 16px;
          font-family: 'Courier New', monospace;
          font-size: 0.9em;
        }

        .log-entry {
          padding: 8px 0;
          border-bottom: 1px solid #ddd;
        }

        .log-entry:last-child {
          border-bottom: none;
        }

        .log-time {
          color: #999;
          margin-right: 12px;
        }

        .log-level {
          margin-right: 12px;
          font-weight: bold;
        }

        .log-info .log-level {
          color: #2196f3;
        }

        .log-warn .log-level {
          color: #ff9800;
        }

        .log-error .log-level {
          color: #f44336;
        }

        .empty-state {
          text-align: center;
          color: #999;
          padding: 40px;
        }

        .loading {
          text-align: center;
          padding: 100px;
          font-size: 1.2em;
          color: #666;
        }

        a {
          color: #2196f3;
          text-decoration: none;
        }

        a:hover {
          text-decoration: underline;
        }
      `}</style>
    </>
  );
}
