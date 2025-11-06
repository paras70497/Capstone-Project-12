import React, { useState } from 'react';
import apiService from '../services/api';

function EndpointTester({ onResponse }) {
  const [loading, setLoading] = useState(null);

  const endpoints = [
    { name: 'Light', path: 'light', description: 'Standard rate limit' },
    { name: 'Standard', path: 'standard', description: 'Default endpoint' },
    { name: 'Heavy', path: 'heavy', description: 'Resource intensive' },
    { name: 'Burst', path: 'burst', description: 'Test burst allowance' },
    { name: 'Async', path: 'async', description: 'Async operation' },
    { name: 'Random', path: 'random', description: 'Random data' },
    { name: 'Info', path: 'info', description: 'Request info' },
  ];

  const handleCall = async (endpoint) => {
    setLoading(endpoint.path);
    const startTime = Date.now();

    try {
      const response = await apiService.callTestEndpoint(endpoint.path);
      const duration = Date.now() - startTime;

      onResponse({
        endpoint: endpoint.name,
        path: endpoint.path,
        status: response.status,
        data: response.data,
        rateLimit: response.rateLimit,
        duration,
        timestamp: new Date(),
        success: true,
      });
    } catch (error) {
      const duration = Date.now() - startTime;

      onResponse({
        endpoint: endpoint.name,
        path: endpoint.path,
        status: error.status,
        data: error.data,
        rateLimit: error.rateLimit,
        duration,
        timestamp: new Date(),
        success: false,
        error: error.message,
      });
    } finally {
      setLoading(null);
    }
  };

  const handleBurst = async () => {
    setLoading('burst-test');
    const results = [];
    
    for (let i = 0; i < 10; i++) {
      try {
        const response = await apiService.callTestEndpoint('burst');
        results.push({ success: true, remaining: response.rateLimit.remaining });
      } catch (error) {
        results.push({ success: false, status: error.status });
      }
    }

    onResponse({
      endpoint: 'Burst Test',
      path: 'burst',
      status: 200,
      data: { results, message: 'Sent 10 rapid requests' },
      timestamp: new Date(),
      success: true,
    });
    
    setLoading(null);
  };

  return (
    <div className="card">
      <h2>Test Endpoints</h2>
      
      <div className="endpoint-grid">
        {endpoints.map((endpoint) => (
          <button
            key={endpoint.path}
            className={`endpoint-btn ${loading === endpoint.path ? 'loading' : ''}`}
            onClick={() => handleCall(endpoint)}
            disabled={loading !== null}
          >
            <div>
              <strong>{endpoint.name}</strong>
              <div style={{ fontSize: '12px', color: '#666', marginTop: '5px' }}>
                {endpoint.description}
              </div>
            </div>
            {loading === endpoint.path && <span>⏳</span>}
          </button>
        ))}
      </div>
      
      <div style={{ marginTop: '20px' }}>
        <button
          className="btn btn-primary"
          onClick={handleBurst}
          disabled={loading !== null}
          style={{ width: '100%' }}
        >
          {loading === 'burst-test' ? '🔥 Sending burst...' : '🔥 Send Burst (10 requests)'}
        </button>
      </div>
    </div>
  );
}

export default EndpointTester;
