import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useDeviceStore, DeviceMetrics, DeviceEvent } from '../store/useDeviceStore';

export const useWebSocket = () => {
  const socketRef = useRef<Socket | null>(null);
  const { updateDeviceMetrics, updateDeviceStatus, addDeviceEvent } = useDeviceStore();

  useEffect(() => {
    // Connect to NestJS WebSocket gateway on port 3001
    const socket = io('http://localhost:3001');
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[WebSocket] Connected to server.');
    });

    socket.on('disconnect', () => {
      console.log('[WebSocket] Disconnected from server.');
    });

    // 1. Metric update listener
    socket.on('device_live_metrics', (data: DeviceMetrics) => {
      updateDeviceMetrics(data.deviceId, data);
    });

    // 2. Status change listener
    socket.on('device_status_changed', (data: { deviceId: string; status: 'ONLINE' | 'OFFLINE' }) => {
      updateDeviceStatus(data.deviceId, data.status);
    });

    // 3. Device event listener
    socket.on('device_event_logged', (data: DeviceEvent) => {
      addDeviceEvent(data);
    });

    return () => {
      socket.disconnect();
    };
  }, [updateDeviceMetrics, updateDeviceStatus, addDeviceEvent]);

  const joinDeviceRoom = (deviceId: string) => {
    socketRef.current?.emit('join_device_room', deviceId);
  };

  const leaveDeviceRoom = (deviceId: string) => {
    socketRef.current?.emit('leave_device_room', deviceId);
  };

  return {
    joinDeviceRoom,
    leaveDeviceRoom,
    isConnected: socketRef.current?.connected ?? false,
  };
};
