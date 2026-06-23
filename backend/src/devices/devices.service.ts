import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class DevicesService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: string) {
    const devices = await this.prisma.device.findMany({
      where: { userId },
      include: {
        metrics: {
          orderBy: { timestamp: 'desc' },
          take: 1,
        },
      },
    });

    return devices.map(d => ({
      ...d,
      latestMetrics: d.metrics[0] || null,
      metrics: undefined, // strip array
    }));
  }

  async findOne(id: string, userId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, userId },
      include: {
        metrics: {
          orderBy: { timestamp: 'desc' },
          take: 1,
        },
        events: {
          orderBy: { timestamp: 'desc' },
          take: 15,
        },
        history: {
          orderBy: { connectedAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    // Calculate duration metrics
    const connectionsCount = await this.prisma.connectionHistory.count({
      where: { deviceId: id },
    });

    const sumDuration = await this.prisma.connectionHistory.aggregate({
      where: { deviceId: id },
      _sum: {
        duration: true,
      },
    });

    return {
      ...device,
      latestMetrics: device.metrics[0] || null,
      metrics: undefined,
      totalConnections: connectionsCount,
      totalConnectionDurationSeconds: sumDuration._sum.duration || 0,
    };
  }

  async delete(id: string, userId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, userId },
    });
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    await this.prisma.device.delete({
      where: { id },
    });
    return { success: true };
  }

  async getMetricsHistory(id: string, userId: string, limit = 50) {
    const device = await this.prisma.device.findFirst({
      where: { id, userId },
    });
    if (!device) {
      throw new NotFoundException('Device not found');
    }

    return this.prisma.deviceMetrics.findMany({
      where: { deviceId: id },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
  }

  async getDeviceEvents(id: string, userId: string, limit = 20) {
    const device = await this.prisma.device.findFirst({
      where: { id, userId },
    });
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    return this.prisma.deviceEvent.findMany({
      where: { deviceId: id },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
  }

  async getAppUsage(id: string, userId: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, userId },
    });
    if (!device) {
      throw new NotFoundException('Device not found');
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return this.prisma.appUsage.findMany({
      where: {
        deviceId: id,
        timestamp: {
          gte: todayStart,
        },
      },
      orderBy: {
        durationSeconds: 'desc',
      },
    });
  }
}
