import React, { useState, useEffect } from 'react';

function RateLimitDisplay({ rateLimit }) {
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (!rateLimit || !rateLimit.reset) return;

    const updateCountdown = () => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = Math.max(0, rateLimit.reset - now);
      setCountdown(remaining);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [rateLimit]);

  if (!rateLimit || rateLimit.limit === 0) {
    return (
      <div className="rate-limit-display">
        <h3>Rate Limit Status</h3>
        <p style={{ marginTop: '10px' }}>No rate limit information available. Make a request to see your quota.</p>
      </div>
    );
  }

  const percentage = (rateLimit.remaining / rateLimit.limit) * 100;
  const progressClass = percentage > 50 ? '' : percentage > 20 ? 'warning' : 'danger';

  const formatTime = (seconds) => {
    if (seconds === 0) return 'Reset now';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  };

  return (
    <div className="rate-limit-display">
      <h3>Rate Limit Status</h3>
      
      <div className="rate-limit-stats">
        <div className="stat-item">
          <span className="stat-value">{rateLimit.remaining}</span>
          <span className="stat-label">Remaining</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{rateLimit.limit}</span>
          <span className="stat-label">Limit</span>
        </div>
        <div className="stat-item">
          <span className="stat-value">{percentage.toFixed(0)}%</span>
          <span className="stat-label">Available</span>
        </div>
      </div>
      
      <div className="progress-bar">
        <div
          className={`progress-fill ${progressClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      
      <div className={`countdown ${countdown > 0 && rateLimit.remaining === 0 ? 'active' : ''}`}>
        {rateLimit.remaining === 0 && countdown > 0 ? (
          <>⏱️ Rate limit exceeded. Resets in: <strong>{formatTime(countdown)}</strong></>
        ) : (
          <>🔄 Quota resets in: {formatTime(countdown)}</>
        )}
      </div>
    </div>
  );
}

export default RateLimitDisplay;
