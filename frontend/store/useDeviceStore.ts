import { create } from 'zustand';

export interface DeviceMetrics {
  id: string;
  deviceId: string;
  batteryPercentage: number;
  batteryHealth: number;
  isCharging: boolean;
  temperature: number;
  cpuUsage: number;
  ramUsage: number;
  ramTotal: number;
  storageUsage: number;
  storageTotal: number;
  networkStatus: string;
  signalStrength?: number;
  timestamp: string;
}

export interface DeviceEvent {
  id: string;
  deviceId: string;
  type: 'CONNECTED' | 'DISCONNECTED' | 'METRIC_WARNING' | 'CRITICAL_ALERT';
  title: string;
  description: string;
  timestamp: string;
}

export interface Device {
  id: string;
  name: string;
  manufacturer: string;
  model: string;
  deviceType: 'USB' | 'WIRELESS';
  os: string;
  osVersion: string;
  serialNumber?: string;
  ipAddress?: string;
  status: 'ONLINE' | 'OFFLINE';
  firstConnected: string;
  lastSeen: string;
  latestMetrics?: DeviceMetrics | null;
}

interface DeviceStore {
  devices: Device[];
  events: DeviceEvent[];
  compareList: string[];
  activeDeviceId: string | null;
  
  setDevices: (devices: Device[]) => void;
  updateDeviceMetrics: (deviceId: string, metrics: DeviceMetrics) => void;
  updateDeviceStatus: (deviceId: string, status: 'ONLINE' | 'OFFLINE') => void;
  addDeviceEvent: (event: DeviceEvent) => void;
  setEvents: (events: DeviceEvent[]) => void;
  setActiveDevice: (id: string | null) => void;
  
  toggleCompare: (deviceId: string) => void;
  clearCompare: () => void;
}

export const useDeviceStore = create<DeviceStore>((set) => ({
  devices: [],
  events: [],
  compareList: [],
  activeDeviceId: null,

  setDevices: (devices) => set({ devices }),
  
  updateDeviceMetrics: (deviceId, metrics) =>
    set((state) => ({
      devices: state.devices.map((device) =>
        device.id === deviceId
          ? { ...device, latestMetrics: metrics, lastSeen: new Date().toISOString() }
          : device
      ),
    })),

  updateDeviceStatus: (deviceId, status) =>
    set((state) => ({
      devices: state.devices.map((device) =>
        device.id === deviceId
          ? { ...device, status, lastSeen: new Date().toISOString() }
          : device
      ),
    })),

  addDeviceEvent: (event) =>
    set((state) => ({
      events: [event, ...state.events].slice(0, 50), // Cap at 50 local events
    })),

  setEvents: (events) => set({ events }),

  setActiveDevice: (id) => set({ activeDeviceId: id }),

  toggleCompare: (deviceId) =>
    set((state) => {
      const isComparing = state.compareList.includes(deviceId);
      if (isComparing) {
        return { compareList: state.compareList.filter((id) => id !== deviceId) };
      } else {
        if (state.compareList.length >= 3) {
          return state; // Limit comparison to 3 devices
        }
        return { compareList: [...state.compareList, deviceId] };
      }
    }),

  clearCompare: () => set({ compareList: [] }),
}));
