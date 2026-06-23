import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { DevicesGateway } from '../gateway/devices.gateway';

@Injectable()
export class MetricsService {
  constructor(
    private prisma: PrismaService,
    private gateway: DevicesGateway,
  ) {}

  async updateMetrics(
    deviceId: string,
    metricsData: {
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
      appUsage?: {
        appName: string;
        packageName: string;
        durationSeconds: number;
      }[];
    },
  ) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
    });

    if (!device) {
      throw new NotFoundException('Device not registered');
    }

    // Save metrics
    const metrics = await this.prisma.deviceMetrics.create({
      data: {
        deviceId,
        batteryPercentage: metricsData.batteryPercentage,
        batteryHealth: metricsData.batteryHealth,
        isCharging: metricsData.isCharging,
        temperature: metricsData.temperature,
        cpuUsage: metricsData.cpuUsage,
        ramUsage: metricsData.ramUsage,
        ramTotal: metricsData.ramTotal,
        storageUsage: metricsData.storageUsage,
        storageTotal: metricsData.storageTotal,
        networkStatus: metricsData.networkStatus,
        signalStrength: metricsData.signalStrength ?? null,
      },
    });

    // Update last seen and status
    const wasOffline = device.status === 'OFFLINE';
    await this.prisma.device.update({
      where: { id: deviceId },
      data: {
        status: 'ONLINE',
        lastSeen: new Date(),
      },
    });

    if (wasOffline) {
      this.gateway.broadcastDeviceStatus(deviceId, 'ONLINE');
      await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          type: 'CONNECTED',
          title: 'Device Online',
          description: `Device ${device.manufacturer} ${device.model} connected back online.`,
        },
      });
      // Track connection history
      await this.prisma.connectionHistory.create({
        data: {
          deviceId,
          connectedAt: new Date(),
        },
      });
    }

    // Process and persist App Usage telemetry
    if (metricsData.appUsage && metricsData.appUsage.length > 0) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      await this.prisma.appUsage.deleteMany({
        where: {
          deviceId,
          timestamp: {
            gte: todayStart,
          },
        },
      });

      await this.prisma.appUsage.createMany({
        data: metricsData.appUsage.map((app) => ({
          deviceId,
          appName: app.appName,
          packageName: app.packageName,
          durationSeconds: app.durationSeconds,
          timestamp: new Date(),
        })),
      });
    }

    // Evaluate Warning thresholds
    await this.evaluateThresholds(deviceId, metricsData, device.name);

    // Broadcast live metrics over WebSocket
    this.gateway.broadcastDeviceMetrics(deviceId, metrics);

    return { success: true };
  }

  private async evaluateThresholds(
    deviceId: string,
    data: any,
    deviceName: string,
  ) {
    // 1. High Temperature Alert
    if (data.temperature > 40) {
      const event = await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          type: 'METRIC_WARNING',
          title: 'High Device Temperature',
          description: `Temperature of ${deviceName} is ${data.temperature}°C, exceeding standard threshold (40°C).`,
        },
      });
      this.gateway.broadcastDeviceEvent(deviceId, event);
    }

    // 2. High CPU usage Alert
    if (data.cpuUsage > 90) {
      const event = await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          type: 'METRIC_WARNING',
          title: 'Extreme CPU Load',
          description: `CPU utilization on ${deviceName} is currently at ${data.cpuUsage}%.`,
        },
      });
      this.gateway.broadcastDeviceEvent(deviceId, event);
    }

    // 3. Low Battery Alert
    if (data.batteryPercentage < 15 && !data.isCharging) {
      const event = await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          type: 'CRITICAL_ALERT',
          title: 'Low Battery Level',
          description: `Battery charge level on ${deviceName} dropped to ${data.batteryPercentage}% and is not charging.`,
        },
      });
      this.gateway.broadcastDeviceEvent(deviceId, event);
    }

    // 4. High Storage utilization Alert
    const storagePercent = (data.storageUsage / data.storageTotal) * 100;
    if (storagePercent > 90) {
      const event = await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          type: 'METRIC_WARNING',
          title: 'Storage Capacity Alert',
          description: `Storage utilization on ${deviceName} has reached ${storagePercent.toFixed(1)}%.`,
        },
      });
      this.gateway.broadcastDeviceEvent(deviceId, event);
    }
  }
}
