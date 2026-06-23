'use client';

import React, { useState, useEffect } from 'react';
import { X, RefreshCw, Smartphone, ShieldCheck } from 'lucide-react';

interface PairingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPairingSuccess: () => void;
}

export const PairingModal: React.FC<PairingModalProps> = ({ isOpen, onClose, onPairingSuccess }) => {
  const [tokenInfo, setTokenInfo] = useState<{ token: string; agentIp: string; agentPort: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchPairingToken = async () => {
    setLoading(true);
    setError('');
    try {
      const authDataStr = localStorage.getItem('auth_data');
      if (!authDataStr) {
        throw new Error('Please login to pairing device');
      }
      const authData = JSON.parse(authDataStr);
      
      const res = await fetch('http://localhost:3001/api/pairings/initiate', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authData.token}`,
        },
      });

      if (!res.ok) {
        throw new Error('Failed to generate pairing token');
      }

      const data = await res.json();
      // Append active userId from storage
      data.userId = authData.userId;
      setTokenInfo(data);
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchPairingToken();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Encode pairing options in QR code payload
  const getQrUrl = () => {
    if (!tokenInfo) return '';
    const payload = {
      token: tokenInfo.token,
      // @ts-ignore
      userId: tokenInfo.userId,
      agentIp: tokenInfo.agentIp,
      agentPort: tokenInfo.agentPort,
    };
    return `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
      JSON.stringify(payload)
    )}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 text-white relative">
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
          <Smartphone className="text-emerald-400 w-5 h-5" />
          Pair New Device
        </h3>
        <p className="text-slate-400 text-sm mb-6">
          Connect your Android companion device wirelessly over the local Wi-Fi network.
        </p>

        {/* Loading / Error States */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-12">
            <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin mb-4" />
            <p className="text-slate-400 text-sm">Generating secure token...</p>
          </div>
        )}

        {error && (
          <div className="text-center py-8">
            <p className="text-rose-400 text-sm mb-4">{error}</p>
            <button
              onClick={fetchPairingToken}
              className="px-4 py-2 bg-indigo-600/30 border border-indigo-500/50 hover:bg-indigo-600/50 rounded-lg text-sm transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* QR Core Box */}
        {!loading && !error && tokenInfo && (
          <div className="flex flex-col items-center">
            <div className="bg-white p-4 rounded-xl mb-6 shadow-2xl border border-slate-700/50">
              <img 
                src={getQrUrl()} 
                alt="DeviceHub Pairing QR Code"
                className="w-56 h-56"
              />
            </div>

            <div className="w-full bg-slate-900/40 border border-slate-800/80 rounded-xl p-4 mb-6">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
                Connection Profile
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Agent Address:</span>
                  <p className="font-mono text-slate-300">{tokenInfo.agentIp}</p>
                </div>
                <div>
                  <span className="text-slate-500">Service Port:</span>
                  <p className="font-mono text-slate-300">{tokenInfo.agentPort}</p>
                </div>
              </div>
            </div>

            <ol className="text-xs text-slate-400 space-y-2 list-decimal list-inside pl-1 self-start mb-6">
              <li>Open the DeviceHub App on your Android device.</li>
              <li>Tap "Pair with Mac Agent" on the bottom action bar.</li>
              <li>Align the scanner box to scan this QR code.</li>
              <li>Wait 2-3 seconds for registration to complete.</li>
            </ol>
            
            <button
              onClick={onPairingSuccess}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-slate-950 font-bold rounded-xl text-sm transition"
            >
              Verify Pairing Complete
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
