'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Laptop, 
  Smartphone, 
  Wifi, 
  Usb, 
  AlertTriangle, 
  Activity, 
  Plus, 
  LogOut, 
  Layers, 
  ShieldAlert, 
  Cpu, 
  Battery, 
  TrendingUp,
  Trash2
} from 'lucide-react';
import { useDeviceStore, Device } from '../store/useDeviceStore';
import { useWebSocket } from '../hooks/useWebSocket';
import { PairingModal } from '../components/PairingModal';

export default function DashboardPage() {
  const { 
    devices, 
    events, 
    compareList, 
    setDevices, 
    setEvents, 
    toggleCompare, 
    clearCompare 
  } = useDeviceStore();
  
  const { joinDeviceRoom } = useWebSocket();

  // Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [authError, setAuthError] = useState('');
  const [userEmail, setUserEmail] = useState('');

  // UI State
  const [isPairingOpen, setIsPairingOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'USB' | 'WIRELESS'>('ALL');

  useEffect(() => {
    // Check local storage for JWT auth session
    const authDataStr = localStorage.getItem('auth_data');
    if (authDataStr) {
      try {
        const authData = JSON.parse(authDataStr);
        setIsAuthenticated(true);
        setUserEmail(authData.email);
        fetchDashboardData(authData.token);
      } catch (e) {
        localStorage.removeItem('auth_data');
      }
    }
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = isRegisterMode ? 'register' : 'login';

    try {
      const res = await fetch(`http://localhost:3001/api/auth/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, passwordHash: authPassword }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Authentication failed');
      }

      const data = await res.json();
      localStorage.setItem('auth_data', JSON.stringify({
        token: data.token,
        userId: data.userId,
        email: data.email
      }));

      setIsAuthenticated(true);
      setUserEmail(data.email);
      fetchDashboardData(data.token);
    } catch (err: any) {
      setAuthError(err.message || 'Server connection error');
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem('auth_data');
    setIsAuthenticated(false);
    setDevices([]);
    setEvents([]);
    clearCompare();
  };

  const fetchDashboardData = async (token: string) => {
    try {
      // 1. Fetch devices list
      const devicesRes = await fetch('http://localhost:3001/api/devices', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (devicesRes.ok) {
        const devicesData = await devicesRes.json();
        setDevices(devicesData);
        // Subscribe to websocket channels for each device
        devicesData.forEach((d: Device) => {
          joinDeviceRoom(d.id);
        });
      }

      // 2. Fetch recent events (alerts)
      // Query events for each device or populate from logs
      // For MVP, we gather recent warnings
      const eventsRes = await fetch('http://localhost:3001/api/devices', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (eventsRes.ok) {
        const devicesList = await eventsRes.json();
        const allEvents = [];
        for (const dev of devicesList) {
          const evRes = await fetch(`http://localhost:3001/api/devices/${dev.id}/events?limit=5`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (evRes.ok) {
            const evData = await evRes.json();
            allEvents.push(...evData);
          }
        }
        // Sort events chronologically
        allEvents.sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setEvents(allEvents.slice(0, 15));
      }
    } catch (e) {
      console.error('Error fetching dashboard content', e);
    }
  };

  const handleDeleteDevice = async (deviceId: string) => {
    const authDataStr = localStorage.getItem('auth_data');
    if (!authDataStr) return;
    const authData = JSON.parse(authDataStr);

    try {
      const res = await fetch(`http://localhost:3001/api/devices/${deviceId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authData.token}` }
      });
      if (res.ok) {
        fetchDashboardData(authData.token);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Stats calculation
  const totalDevicesCount = devices.length;
  const onlineDevicesCount = devices.filter(d => d.status === 'ONLINE').length;
  const offlineDevicesCount = totalDevicesCount - onlineDevicesCount;
  const recentAlertsCount = events.filter(e => e.type.includes('WARNING') || e.type.includes('ALERT')).length;

  const filteredDevices = devices.filter(d => {
    if (selectedCategory === 'ALL') return true;
    return d.deviceType === selectedCategory;
  });

  // Render Login Portal if not logged in
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel w-full max-w-md rounded-3xl p-8 text-white">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold tracking-tight mb-2 bg-gradient-to-r from-violet-400 via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
              DeviceHub
            </h1>
            <p className="text-slate-400 text-sm">
              Cross-Platform Device Intelligence Platform
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Email Address</label>
              <input 
                type="email" 
                required
                value={authEmail}
                onChange={e => setAuthEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl glass-input text-sm"
                placeholder="admin@devicehub.local"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Password</label>
              <input 
                type="password" 
                required
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl glass-input text-sm"
                placeholder="••••••••"
              />
            </div>

            {authError && (
              <p className="text-rose-400 text-xs text-center">{authError}</p>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-sm transition"
            >
              {isRegisterMode ? 'Sign Up' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => setIsRegisterMode(!isRegisterMode)}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition"
            >
              {isRegisterMode ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 overflow-hidden h-screen text-slate-200">
      {/* Sidebar Panel */}
      <aside className="w-64 border-r border-slate-800/80 bg-slate-950/40 backdrop-blur-md p-6 flex flex-col justify-between hidden md:flex">
        <div className="space-y-8">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
              DeviceHub
            </h2>
            <span className="text-xs text-slate-500 font-semibold tracking-wider uppercase">Console</span>
          </div>

          <nav className="space-y-2">
            <button className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 font-bold text-sm text-left transition">
              <Activity className="w-4.5 h-4.5" />
              Dashboard
            </button>
            <button 
              onClick={() => setIsPairingOpen(true)}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl hover:bg-slate-800/40 text-slate-400 hover:text-white font-medium text-sm text-left transition"
            >
              <Plus className="w-4.5 h-4.5" />
              Pair Device
            </button>
          </nav>

          {/* Comparison Drawer */}
          {compareList.length > 0 && (
            <div className="border border-slate-800/80 rounded-xl p-4 bg-slate-900/30">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-violet-400" />
                Comparison ({compareList.length})
              </h4>
              <ul className="space-y-2 text-xs text-slate-300 mb-3">
                {compareList.map(id => {
                  const dev = devices.find(d => d.id === id);
                  return <li key={id} className="truncate">• {dev?.name || 'Device'}</li>;
                })}
              </ul>
              <button 
                onClick={clearCompare}
                className="w-full py-1.5 border border-slate-700/50 hover:bg-slate-800 text-xs rounded-lg transition"
              >
                Clear Selections
              </button>
            </div>
          )}
        </div>

        {/* User Footer */}
        <div className="border-t border-slate-800/80 pt-4 flex flex-col gap-2">
          <div className="truncate text-xs text-slate-500" title={userEmail}>
            Logged in as:<br/>
            <span className="font-semibold text-slate-300">{userEmail}</span>
          </div>
          <button 
            onClick={handleSignOut}
            className="flex items-center gap-2 text-slate-400 hover:text-rose-400 text-xs font-semibold py-1.5 transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-y-auto bg-[#0d0c15]">
        {/* Top Header */}
        <header className="border-b border-slate-800/80 px-8 py-4 flex items-center justify-between backdrop-blur-md bg-slate-950/20">
          <h1 className="text-xl font-bold">Workspace Overview</h1>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsPairingOpen(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-sm font-bold rounded-xl shadow-lg transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Pair Device
            </button>
          </div>
        </header>

        {/* Content Body */}
        <div className="flex-1 p-8 space-y-8 max-w-7xl w-full mx-auto">
          {/* Summary Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-2xl p-6">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Devices</span>
              <p className="text-3xl font-extrabold mt-1 text-slate-100">{totalDevicesCount}</p>
            </div>
            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-emerald-500">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Online</span>
              <p className="text-3xl font-extrabold mt-1 text-emerald-400">{onlineDevicesCount}</p>
            </div>
            <div className="glass-panel rounded-2xl p-6">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Offline</span>
              <p className="text-3xl font-extrabold mt-1 text-slate-400">{offlineDevicesCount}</p>
            </div>
            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-amber-500">
              <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">System Warnings</span>
              <p className="text-3xl font-extrabold mt-1 text-amber-400">{recentAlertsCount}</p>
            </div>
          </div>

          {/* Comparative Section (Triggers when compare list has items) */}
          {compareList.length > 0 && (
            <div className="glass-panel rounded-2xl p-6 border border-violet-500/20 bg-violet-600/5">
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Layers className="text-violet-400 w-5 h-5" />
                Hardware Comparison Grid
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {compareList.map(id => {
                  const dev = devices.find(d => d.id === id);
                  if (!dev) return null;
                  const metrics = dev.latestMetrics;
                  return (
                    <div key={id} className="border border-slate-800/80 rounded-xl p-4 bg-slate-900/40">
                      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
                        <h3 className="font-bold truncate">{dev.name}</h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 font-semibold">{dev.deviceType}</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between"><span className="text-slate-500">Manufacturer:</span> <span>{dev.manufacturer}</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Platform:</span> <span>{dev.os} ({dev.osVersion})</span></div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Battery Status:</span> 
                          <span>{metrics ? `${metrics.batteryPercentage}% (Health: ${metrics.batteryHealth}%)` : 'N/A'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">CPU Load:</span> 
                          <span>{metrics ? `${metrics.cpuUsage.toFixed(1)}%` : 'N/A'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Memory:</span> 
                          <span>{metrics ? `${((metrics.ramUsage/metrics.ramTotal)*100).toFixed(1)}% used` : 'N/A'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Storage Capacity:</span> 
                          <span>{metrics ? `${((metrics.storageUsage/metrics.storageTotal)*100).toFixed(1)}% used` : 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Grid: Devices and Alert Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Devices Section */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Discovered Devices</h2>
                <div className="flex border border-slate-800/80 rounded-lg p-0.5 bg-slate-950/20 text-xs">
                  <button 
                    onClick={() => setSelectedCategory('ALL')}
                    className={`px-3 py-1.5 rounded-md font-semibold transition ${selectedCategory === 'ALL' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    All
                  </button>
                  <button 
                    onClick={() => setSelectedCategory('WIRELESS')}
                    className={`px-3 py-1.5 rounded-md font-semibold transition ${selectedCategory === 'WIRELESS' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    Wi-Fi
                  </button>
                  <button 
                    onClick={() => setSelectedCategory('USB')}
                    className={`px-3 py-1.5 rounded-md font-semibold transition ${selectedCategory === 'USB' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    USB
                  </button>
                </div>
              </div>

              {/* Devices Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredDevices.map(device => {
                  const isOnline = device.status === 'ONLINE';
                  const metrics = device.latestMetrics;
                  const isComparing = compareList.includes(device.id);

                  return (
                    <div key={device.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between relative group">
                      {/* Delete icon */}
                      <button
                        onClick={() => handleDeleteDevice(device.id)}
                        className="absolute top-4 right-4 text-slate-500 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition duration-200"
                        title="Remove Device"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <div>
                        {/* Device Header */}
                        <div className="flex items-center gap-3 mb-4">
                          <div className="p-2.5 rounded-xl bg-slate-800/50 border border-slate-700/30">
                            {device.deviceType === 'USB' ? (
                              <Usb className="w-5 h-5 text-indigo-400" />
                            ) : (
                              <Smartphone className="w-5 h-5 text-indigo-400" />
                            )}
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-100 text-sm truncate max-w-[150px]">{device.name}</h3>
                            <span className="text-xs text-slate-500 font-semibold">{device.manufacturer}</span>
                          </div>
                        </div>

                        {/* Connection Indicators */}
                        <div className="flex items-center gap-1.5 mb-6 text-xs font-semibold text-slate-400">
                          <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500 pulse-green' : 'bg-rose-500'}`} />
                          <span className="capitalize">{device.status.toLowerCase()}</span>
                          <span className="text-slate-600">•</span>
                          {device.deviceType === 'USB' ? (
                            <span className="flex items-center gap-0.5"><Usb className="w-3 h-3" />USB</span>
                          ) : (
                            <span className="flex items-center gap-0.5"><Wifi className="w-3 h-3" />{device.ipAddress || 'Wi-Fi'}</span>
                          )}
                        </div>

                        {/* Metrics Progress bars */}
                        {metrics && (
                          <div className="space-y-3 mb-6">
                            {/* Battery indicator */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs font-medium">
                                <span className="text-slate-500">Battery Level</span>
                                <span className="text-slate-300">{metrics.batteryPercentage}%</span>
                              </div>
                              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div 
                                  className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                                  style={{ width: `${metrics.batteryPercentage}%` }}
                                />
                              </div>
                            </div>
                            {/* CPU usage */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs font-medium">
                                <span className="text-slate-500">CPU Load</span>
                                <span className="text-slate-300">{metrics.cpuUsage.toFixed(0)}%</span>
                              </div>
                              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div 
                                  className="bg-indigo-400 h-full rounded-full transition-all duration-500" 
                                  style={{ width: `${metrics.cpuUsage}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="flex items-center justify-between border-t border-slate-800/80 pt-4 mt-2">
                        <button
                          onClick={() => toggleCompare(device.id)}
                          className={`text-xs font-bold transition ${isComparing ? 'text-violet-400' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                          {isComparing ? 'Comparing' : 'Compare'}
                        </button>
                        <Link
                          href={`/devices/${device.id}`}
                          className="px-3.5 py-1.5 bg-slate-800/80 hover:bg-indigo-600 hover:text-white border border-slate-700/50 rounded-xl text-xs font-bold text-slate-300 transition"
                        >
                          View Analytics
                        </Link>
                      </div>
                    </div>
                  );
                })}

                {filteredDevices.length === 0 && (
                  <div className="col-span-2 glass-panel rounded-2xl p-12 text-center text-slate-500">
                    <Laptop className="w-12 h-12 mx-auto mb-4 text-slate-700" />
                    <p className="text-sm font-medium">No registered devices matching this connection filter.</p>
                    <button 
                      onClick={() => setIsPairingOpen(true)}
                      className="mt-4 text-xs font-bold text-indigo-400 hover:text-indigo-300 transition"
                    >
                      Pair Device Now
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Alert / Event Logs Panel */}
            <div className="space-y-6">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <ShieldAlert className="text-rose-400 w-5 h-5" />
                Live Connection Log
              </h2>
              <div className="glass-panel rounded-2xl p-5 space-y-4 max-h-[560px] overflow-y-auto bg-slate-950/20">
                {events.map(event => {
                  const isWarning = event.type.includes('WARNING') || event.type.includes('ALERT');
                  return (
                    <div 
                      key={event.id}
                      className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/30 text-xs flex gap-3 items-start"
                    >
                      <div className="mt-0.5">
                        {isWarning ? (
                          <AlertTriangle className="w-4.5 h-4.5 text-amber-500" />
                        ) : (
                          <Activity className="w-4.5 h-4.5 text-emerald-500" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-bold text-slate-200">{event.title}</h4>
                        <p className="text-slate-400 leading-normal">{event.description}</p>
                        <span className="text-[10px] text-slate-600 block pt-1 font-medium">
                          {new Date(event.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {events.length === 0 && (
                  <div className="text-center py-12 text-slate-600 text-xs">
                    <Activity className="w-8 h-8 mx-auto mb-2 text-slate-800" />
                    No network log activities recorded.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* QR Pairing Modal */}
      <PairingModal 
        isOpen={isPairingOpen}
        onClose={() => setIsPairingOpen(false)}
        onPairingSuccess={() => {
          setIsPairingOpen(false);
          // Refresh dashboard data
          const authDataStr = localStorage.getItem('auth_data');
          if (authDataStr) {
            const authData = JSON.parse(authDataStr);
            fetchDashboardData(authData.token);
          }
        }}
      />
    </div>
  );
}
