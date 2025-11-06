import React from 'react';

function ResponseDisplay({ response }) {
  if (!response) {
    return (
      <div className="card">
        <h2>Latest Response</h2>
        <p style={{ color: '#666', textAlign: 'center', padding: '20px' }}>
          Make a request to see the response here
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Latest Response</h2>
      
      <div style={{ marginBottom: '15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <span><strong>Endpoint:</strong> {response.endpoint} ({response.path})</span>
          <span className={`status ${response.success ? 'success' : 'error'}`}>
            {response.status}
          </span>
        </div>
        
        <div style={{ fontSize: '12px', color: '#666' }}>
          <span>⏱️ {response.duration}ms</span>
          {' • '}
          <span>🕒 {response.timestamp.toLocaleTimeString()}</span>
        </div>
      </div>
      
      {response.rateLimit && response.rateLimit.limit > 0 && (
        <div style={{ 
          background: '#f8f9fa', 
          padding: '10px', 
          borderRadius: '5px', 
          marginBottom: '15px',
          fontSize: '12px'
        }}>
          <strong>Rate Limit Headers:</strong>
          <div style={{ marginTop: '5px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
            <div>X-RateLimit-Limit: {response.rateLimit.limit}</div>
            <div>X-RateLimit-Remaining: {response.rateLimit.remaining}</div>
            <div>X-RateLimit-Reset: {new Date(response.rateLimit.reset * 1000).toLocaleTimeString()}</div>
            {response.rateLimit.retryAfter > 0 && (
              <div>Retry-After: {response.rateLimit.retryAfter}s</div>
            )}
          </div>
        </div>
      )}
      
      {response.error && (
        <div className="alert alert-error" style={{ marginBottom: '15px' }}>
          <strong>Error:</strong> {response.error}
        </div>
      )}
      
      <div className="response-display">
        {JSON.stringify(response.data, null, 2)}
      </div>
    </div>
  );
}

export default ResponseDisplay;
