'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { 
  ArrowLeft, 
  Smartphone, 
  Battery, 
  Cpu, 
  HardDrive, 
  Flame, 
  Wifi, 
  Calendar, 
  Sparkles, 
  Activity, 
  AlertTriangle 
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { useDeviceStore, Device, DeviceMetrics } from '../../../store/useDeviceStore';
import { useWebSocket } from '../../../hooks/useWebSocket';

export default function DeviceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const deviceId = params.id as string;
  
  const { devices, setDevices, events } = useDeviceStore();
  const { joinDeviceRoom, leaveDeviceRoom } = useWebSocket();

  const [deviceDetails, setDeviceDetails] = useState<any>(null);
  const [metricsHistory, setMetricsHistory] = useState<DeviceMetrics[]>([]);
  const [aiInsights, setAiInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [activeTab, setActiveTab] = useState<'REALTIME' | 'HISTORY' | 'APP_USAGE'>('REALTIME');
  
  const [appUsageData, setAppUsageData] = useState<{ appName: string; packageName: string; durationSeconds: number }[]>([]);
  const [loadingAppUsage, setLoadingAppUsage] = useState(false);

  const activeDevice = devices.find(d => d.id === deviceId) || deviceDetails;

  useEffect(() => {
    const authDataStr = localStorage.getItem('auth_data');
    if (!authDataStr) {
      router.push('/');
      return;
    }
    const authData = JSON.parse(authDataStr);
    
    // Subscribe to WebSocket room
    joinDeviceRoom(deviceId);
    fetchDeviceData(authData.token);
    fetchAiInsights(authData.token);

    return () => {
      leaveDeviceRoom(deviceId);
    };
  }, [deviceId]);

  const fetchDeviceData = async (token: string) => {
    try {
      // 1. Fetch details
      const detailRes = await fetch(`http://localhost:3001/api/devices/${deviceId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (detailRes.ok) {
        const detailData = await detailRes.json();
        setDeviceDetails(detailData);
        
        // Sync the Zustand store
        const currentDevices = useDeviceStore.getState().devices;
        const exists = currentDevices.some(d => d.id === detailData.id);
        if (!exists) {
          setDevices([...currentDevices, detailData]);
        } else {
          setDevices(currentDevices.map(d => d.id === detailData.id ? { ...d, ...detailData } : d));
        }
      }

      // 2. Fetch history
      const historyRes = await fetch(`http://localhost:3001/api/devices/${deviceId}/metrics/history?limit=30`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (historyRes.ok) {
        const historyData = await historyRes.json();
        // Recharts prefers chronological order
        historyData.reverse();
        setMetricsHistory(historyData);
      }

      // 3. Fetch app usage
      await fetchAppUsage(token);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAppUsage = async (token: string) => {
    setLoadingAppUsage(true);
    try {
      const res = await fetch(`http://localhost:3001/api/devices/${deviceId}/app-usage`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAppUsageData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingAppUsage(false);
    }
  };

  const fetchAiInsights = async (token: string) => {
    setLoadingInsights(true);
    try {
      const res = await fetch(`http://localhost:3001/api/devices/${deviceId}/insights`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAiInsights(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingInsights(false);
    }
  };

  // Keep metrics history synced with live updates
  useEffect(() => {
    if (activeDevice?.latestMetrics) {
      setMetricsHistory(prev => {
        const last = prev[prev.length - 1];
        if (last?.id === activeDevice.latestMetrics?.id) return prev;
        const updated = [...prev, activeDevice.latestMetrics as DeviceMetrics];
        return updated.slice(-30); // limit to 30 elements
      });
    }
  }, [activeDevice?.latestMetrics]);

  if (!activeDevice) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-slate-400">
        <p className="mb-4">Connecting to device workspace...</p>
        <button onClick={() => router.push('/')} className="text-indigo-400 font-semibold hover:underline">
          Go back to dashboard
        </button>
      </div>
    );
  }

  const live = activeDevice.latestMetrics || (deviceDetails?.latestMetrics as DeviceMetrics);
  const isOnline = activeDevice.status === 'ONLINE';

  // Format history data for charting
  const chartData = metricsHistory.map(m => ({
    time: new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    cpu: m.cpuUsage,
    ram: (m.ramUsage / m.ramTotal) * 100,
    temp: m.temperature,
    battery: m.batteryPercentage
  }));

  return (
    <div className="flex-1 flex flex-col bg-[#0d0c15] text-slate-200">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 px-8 py-4 flex items-center justify-between backdrop-blur-md bg-slate-950/20">
        <button 
          onClick={() => router.push('/')}
          className="flex items-center gap-2 text-slate-400 hover:text-white font-bold text-sm transition"
        >
          <ArrowLeft className="w-5 h-5" />
          Dashboard
        </button>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500 pulse-green' : 'bg-rose-500'}`} />
          <span className="text-xs font-semibold uppercase">{activeDevice.status}</span>
        </div>
      </header>

      {/* Main Grid */}
      <div className="flex-1 p-8 space-y-8 max-w-7xl w-full mx-auto">
        {/* Device Hero Title */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/60 pb-6">
          <div className="flex items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400">
              <Smartphone className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white">{activeDevice.name}</h1>
              <p className="text-slate-400 text-sm mt-0.5">
                {activeDevice.manufacturer} {activeDevice.model} • {activeDevice.os} ({activeDevice.osVersion})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs font-medium text-slate-400 bg-slate-950/30 border border-slate-900 rounded-xl p-4">
            <div>
              <span className="text-slate-500">Connection Mode:</span>
              <p className="text-slate-200 font-bold">{activeDevice.deviceType}</p>
            </div>
            <div>
              <span className="text-slate-500">Address IP:</span>
              <p className="text-slate-200 font-bold font-mono">{activeDevice.ipAddress || 'USB Link'}</p>
            </div>
          </div>
        </div>

        {/* Live Gauges Section */}
        {live ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <GaugeCard title="Battery level" value={`${live.batteryPercentage}%`} icon={<Battery className="w-5 h-5 text-emerald-400" />}>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mt-3">
                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${live.batteryPercentage}%` }} />
              </div>
            </GaugeCard>

            <GaugeCard title="CPU Load" value={`${live.cpuUsage.toFixed(1)}%`} icon={<Cpu className="w-5 h-5 text-indigo-400" />}>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mt-3">
                <div className="bg-indigo-400 h-full rounded-full" style={{ width: `${live.cpuUsage}%` }} />
              </div>
            </GaugeCard>

            <GaugeCard title="Memory Allocation" value={`${((live.ramUsage/live.ramTotal)*100).toFixed(1)}%`} icon={<Activity className="w-5 h-5 text-violet-400" />}>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mt-3">
                <div className="bg-violet-400 h-full rounded-full" style={{ width: `${(live.ramUsage/live.ramTotal)*100}%` }} />
              </div>
            </GaugeCard>

            <GaugeCard title="Temperature" value={`${live.temperature.toFixed(1)} °C`} icon={<Flame className="w-5 h-5 text-amber-500" />}>
              <div className="flex justify-between items-center text-xs mt-3 text-slate-500">
                <span>Critical threshold:</span>
                <span className="font-semibold text-slate-400">40.0 °C</span>
              </div>
            </GaugeCard>
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-8 text-center text-slate-500">
            Waiting for telemetry packets to initiate gauges...
          </div>
        )}

        {/* Central Core: Charts & AI insights */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Charts widget */}
          <div className="lg:col-span-2 space-y-6">
            <div className="flex border-b border-slate-800/80 text-sm gap-6">
              <button 
                onClick={() => setActiveTab('REALTIME')}
                className={`pb-3 font-semibold transition ${activeTab === 'REALTIME' ? 'border-b-2 border-indigo-500 text-indigo-400' : 'text-slate-500 hover:text-white'}`}
              >
                Performance Timeline
              </button>
              <button 
                onClick={() => setActiveTab('HISTORY')}
                className={`pb-3 font-semibold transition ${activeTab === 'HISTORY' ? 'border-b-2 border-indigo-500 text-indigo-400' : 'text-slate-500 hover:text-white'}`}
              >
                Temperature Curves
              </button>
              <button 
                onClick={() => setActiveTab('APP_USAGE')}
                className={`pb-3 font-semibold transition ${activeTab === 'APP_USAGE' ? 'border-b-2 border-indigo-500 text-indigo-400' : 'text-slate-500 hover:text-white'}`}
              >
                App Activity
              </button>
            </div>

            {activeTab === 'APP_USAGE' ? (
              loadingAppUsage ? (
                <div className="glass-panel rounded-2xl p-12 text-center text-slate-500 h-96 flex flex-col justify-center items-center">
                  <Activity className="w-10 h-10 mb-4 animate-spin text-indigo-400" />
                  <p className="text-sm">Loading application usage statistics...</p>
                </div>
              ) : appUsageData.length > 0 ? (
                <div className="glass-panel rounded-2xl p-6 h-96">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={appUsageData.map(d => ({
                        name: d.appName,
                        durationMin: Math.round(d.durationSeconds / 60)
                      }))}
                      layout="vertical"
                      margin={{ top: 10, right: 30, left: 30, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis type="number" stroke="#475569" fontSize={10} unit="m" />
                      <YAxis type="category" dataKey="name" stroke="#475569" fontSize={10} width={80} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }}
                        formatter={(value: any) => [`${value} min`, 'Usage Time']}
                      />
                      <Bar dataKey="durationMin" fill="#c084fc" radius={[0, 4, 4, 0]} barSize={15} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="glass-panel rounded-2xl p-12 text-center text-slate-500 h-96 flex flex-col justify-center items-center">
                  <Activity className="w-10 h-10 mb-4 text-slate-600" />
                  <p className="text-sm">No app usage logs synced today. Enable Usage Access and sync from the phone!</p>
                </div>
              )
            ) : chartData.length > 0 ? (
              <div className="glass-panel rounded-2xl p-6 h-96">
                {activeTab === 'REALTIME' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#818cf8" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorRam" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#c084fc" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#c084fc" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="time" stroke="#475569" fontSize={10} />
                      <YAxis stroke="#475569" fontSize={10} unit="%" />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                      <Area type="monotone" dataKey="cpu" name="CPU Load" stroke="#818cf8" fillOpacity={1} fill="url(#colorCpu)" strokeWidth={2} />
                      <Area type="monotone" dataKey="ram" name="Memory Load" stroke="#c084fc" fillOpacity={1} fill="url(#colorRam)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="time" stroke="#475569" fontSize={10} />
                      <YAxis stroke="#475569" fontSize={10} unit="°C" />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                      <Line type="monotone" dataKey="temp" name="Device Temp" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            ) : (
              <div className="glass-panel rounded-2xl p-12 text-center text-slate-500 h-96 flex flex-col justify-center items-center">
                <Activity className="w-10 h-10 mb-4 animate-pulse text-indigo-400" />
                <p className="text-sm">Accumulating metrics charts stream...</p>
              </div>
            )}
          </div>

          {/* AI Insights Card */}
          <div className="space-y-6">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="text-violet-400 w-5 h-5" />
              AI Device Diagnostics
            </h2>

            <div className="glass-panel rounded-2xl p-5 border border-violet-500/20 bg-violet-600/5 relative overflow-hidden flex flex-col justify-between min-h-[340px]">
              {loadingInsights ? (
                <div className="flex flex-col items-center justify-center py-20 flex-1">
                  <Sparkles className="w-8 h-8 text-indigo-400 animate-spin mb-4" />
                  <p className="text-slate-400 text-xs">Ollama analyzing metric history...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {aiInsights.map((insight, idx) => (
                    <div key={idx} className="flex gap-2.5 items-start text-xs leading-normal">
                      <span className="mt-1 flex-shrink-0 w-2 h-2 rounded-full bg-violet-400" />
                      <p className="text-slate-300 font-medium">{insight}</p>
                    </div>
                  ))}

                  {aiInsights.length === 0 && (
                    <p className="text-xs text-slate-500 italic py-12 text-center">
                      No hardware alerts generated yet.
                    </p>
                  )}
                </div>
              )}

              <button
                onClick={async () => {
                  const authDataStr = localStorage.getItem('auth_data');
                  if (authDataStr) {
                    const authData = JSON.parse(authDataStr);
                    fetchAiInsights(authData.token);
                  }
                }}
                className="w-full mt-6 py-2 border border-violet-500/30 hover:bg-violet-600/10 text-xs font-bold text-violet-400 rounded-xl transition flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                Regenerate Insights
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Subcomponents helper
const GaugeCard: React.FC<{ title: string; value: string; icon: React.ReactNode; children?: React.ReactNode }> = ({
  title,
  value,
  icon,
  children,
}) => {
  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between h-36">
      <div className="flex items-center justify-between">
        <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">{title}</span>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-extrabold text-slate-100 mt-1">{value}</p>
        {children}
      </div>
    </div>
  );
};
