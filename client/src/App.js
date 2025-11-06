import React, { useState, useEffect } from 'react';
import './index.css';
import AuthSection from './components/AuthSection';
import RateLimitDisplay from './components/RateLimitDisplay';
import EndpointTester from './components/EndpointTester';
import ResponseDisplay from './components/ResponseDisplay';
import RequestHistory from './components/RequestHistory';
import RateLimitChart from './components/RateLimitChart';

function App() {
  const [user, setUser] = useState(null);
  const [currentRateLimit, setCurrentRateLimit] = useState({
    limit: 0,
    remaining: 0,
    reset: 0,
  });
  const [latestResponse, setLatestResponse] = useState(null);
  const [requestHistory, setRequestHistory] = useState([]);

  // Load user from localStorage on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    
    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (err) {
        console.error('Failed to parse stored user:', err);
      }
    }
  }, []);

  // Save user to localStorage when it changes
  useEffect(() => {
    if (user) {
      localStorage.setItem('user', JSON.stringify(user));
    } else {
      localStorage.removeItem('user');
      // Clear history on logout
      setRequestHistory([]);
      setLatestResponse(null);
      setCurrentRateLimit({ limit: 0, remaining: 0, reset: 0 });
    }
  }, [user]);

  const handleResponse = (response) => {
    setLatestResponse(response);
    
    if (response.rateLimit) {
      setCurrentRateLimit(response.rateLimit);
    }
    
    // Add to history (keep last 50)
    setRequestHistory((prev) => {
      const updated = [response, ...prev];
      return updated.slice(0, 50);
    });
  };

  const clearHistory = () => {
    setRequestHistory([]);
    setLatestResponse(null);
  };

  return (
    <div className="App">
      <div className="header">
        <h1>🚦 Rate Limiter Test Client</h1>
        <p>
          Test API rate limiting with Redis-backed throttling. Monitor your request quota,
          view rate limit headers, and visualize remaining capacity in real-time.
        </p>
        {user && (
          <div style={{ marginTop: '10px', fontSize: '14px' }}>
            👤 Logged in as <strong>{user.username}</strong> ({user.tier} tier)
          </div>
        )}
      </div>

      <div className="main-grid">
        <AuthSection user={user} setUser={setUser} />
        <RateLimitDisplay rateLimit={currentRateLimit} />
      </div>

      <div className="main-grid">
        <EndpointTester onResponse={handleResponse} />
        <ResponseDisplay response={latestResponse} />
      </div>

      <RateLimitChart history={requestHistory} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <h2 style={{ margin: 0 }}>Request History</h2>
        {requestHistory.length > 0 && (
          <button 
            className="btn btn-secondary" 
            onClick={clearHistory}
            style={{ padding: '8px 16px' }}
          >
            Clear History
          </button>
        )}
      </div>
      <RequestHistory history={requestHistory} />

      <div style={{ 
        background: 'white', 
        borderRadius: '10px', 
        padding: '20px', 
        marginTop: '20px',
        textAlign: 'center',
        fontSize: '14px',
        color: '#666'
      }}>
        <p>
          💡 <strong>Tip:</strong> Try sending multiple rapid requests to test the rate limiter.
          Watch the remaining quota decrease and observe the 429 responses when limits are exceeded.
        </p>
        <p style={{ marginTop: '10px' }}>
          Different user tiers have different rate limits. Premium users get 5x more requests than standard users.
        </p>
      </div>
    </div>
  );
}

export default App;
