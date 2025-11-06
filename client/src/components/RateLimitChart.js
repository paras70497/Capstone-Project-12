import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';

function RateLimitChart({ history }) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    if (history.length === 0) return;

    // Take last 20 requests for the chart
    const recentHistory = history.slice(-20);
    
    const data = recentHistory.map((item, index) => ({
      request: index + 1,
      remaining: item.rateLimit?.remaining || 0,
      limit: item.rateLimit?.limit || 100,
      success: item.success ? 1 : 0,
      time: item.timestamp.toLocaleTimeString(),
    }));

    setChartData(data);
  }, [history]);

  if (chartData.length === 0) {
    return (
      <div className="card">
        <h2>Rate Limit Visualization</h2>
        <p style={{ color: '#666', textAlign: 'center', padding: '40px' }}>
          Make some requests to see the visualization
        </p>
      </div>
    );
  }

  const throttledCount = history.filter(h => !h.success && h.status === 429).length;
  const successCount = history.filter(h => h.success).length;
  const totalRequests = history.length;
  const throttleRate = totalRequests > 0 ? ((throttledCount / totalRequests) * 100).toFixed(1) : 0;

  return (
    <div className="card">
      <h2>Rate Limit Visualization</h2>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(4, 1fr)', 
        gap: '10px', 
        marginBottom: '20px' 
      }}>
        <div style={{ 
          background: '#f8f9fa', 
          padding: '15px', 
          borderRadius: '5px', 
          textAlign: 'center' 
        }}>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#667eea' }}>
            {totalRequests}
          </div>
          <div style={{ fontSize: '12px', color: '#666' }}>Total Requests</div>
        </div>
        
        <div style={{ 
          background: '#d4edda', 
          padding: '15px', 
          borderRadius: '5px', 
          textAlign: 'center' 
        }}>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#155724' }}>
            {successCount}
          </div>
          <div style={{ fontSize: '12px', color: '#155724' }}>Successful</div>
        </div>
        
        <div style={{ 
          background: '#f8d7da', 
          padding: '15px', 
          borderRadius: '5px', 
          textAlign: 'center' 
        }}>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#721c24' }}>
            {throttledCount}
          </div>
          <div style={{ fontSize: '12px', color: '#721c24' }}>Throttled</div>
        </div>
        
        <div style={{ 
          background: '#fff3cd', 
          padding: '15px', 
          borderRadius: '5px', 
          textAlign: 'center' 
        }}>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#856404' }}>
            {throttleRate}%
          </div>
          <div style={{ fontSize: '12px', color: '#856404' }}>Throttle Rate</div>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={250}>
        <AreaChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="request" label={{ value: 'Request #', position: 'insideBottom', offset: -5 }} />
          <YAxis label={{ value: 'Remaining Quota', angle: -90, position: 'insideLeft' }} />
          <Tooltip 
            contentStyle={{ background: '#fff', border: '1px solid #ccc' }}
            labelFormatter={(value) => `Request ${value}`}
          />
          <Legend />
          <Area 
            type="monotone" 
            dataKey="limit" 
            stroke="#667eea" 
            fill="#667eea" 
            fillOpacity={0.1}
            name="Rate Limit"
          />
          <Area 
            type="monotone" 
            dataKey="remaining" 
            stroke="#4caf50" 
            fill="#4caf50" 
            fillOpacity={0.3}
            name="Remaining Quota"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default RateLimitChart;
