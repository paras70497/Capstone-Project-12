import React from 'react';

function RequestHistory({ history }) {
  if (history.length === 0) {
    return (
      <div className="card">
        <h2>Request History</h2>
        <p style={{ color: '#666', textAlign: 'center', padding: '20px' }}>
          No requests made yet
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Request History ({history.length})</h2>
      
      <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
        {history.map((item, index) => (
          <div
            key={index}
            className={`history-item ${!item.success ? 'throttled' : ''}`}
          >
            <div className="timestamp">
              {item.timestamp.toLocaleString()}
            </div>
            <div className="endpoint">
              {item.endpoint} - /{item.path}
            </div>
            <div>
              <span className={`status ${item.success ? 'success' : 'error'}`}>
                {item.status}
              </span>
              <span style={{ fontSize: '12px', color: '#666' }}>
                {item.duration}ms
              </span>
              {item.rateLimit && (
                <span style={{ fontSize: '12px', marginLeft: '10px' }}>
                  {item.rateLimit.remaining}/{item.rateLimit.limit} remaining
                </span>
              )}
            </div>
            {item.error && (
              <div style={{ 
                marginTop: '8px', 
                fontSize: '12px', 
                color: '#721c24',
                background: 'rgba(220, 53, 69, 0.1)',
                padding: '5px 10px',
                borderRadius: '3px'
              }}>
                ⚠️ {item.error}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default RequestHistory;
