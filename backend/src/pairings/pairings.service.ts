import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as os from 'os';
import * as crypto from 'crypto';

@Injectable()
export class PairingsService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async initiate(userId: string) {
    const token = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins expiry

    await this.prisma.pairing.create({
      data: {
        token,
        expiresAt,
      },
    });

    const localIp = this.getLocalIp();

    return {
      token,
      agentIp: localIp,
      agentPort: 3001, // NestJS backend port
      expiresAt,
    };
  }

  async handshake(
    token: string,
    userId: string,
    deviceSpecs: {
      name: string;
      manufacturer: string;
      model: string;
      os: string;
      osVersion: string;
      serialNumber?: string;
      ipAddress?: string;
    },
  ) {
    let activeUserId = userId;

    // Handle USB Device Connection / Disconnection bypass
    if (token.startsWith('usb-pairing-token-bypass')) {
      const firstUser = await this.prisma.user.findFirst();
      if (firstUser) {
        activeUserId = firstUser.id;
      } else {
        const defaultUser = await this.prisma.user.upsert({
          where: { email: 'admin@devicehub.local' },
          update: {},
          create: {
            email: 'admin@devicehub.local',
            passwordHash: '$2b$10$defaultPlaceholderHashValueForLocalDevAdminPass',
          },
        });
        activeUserId = defaultUser.id;
      }

      const serial = deviceSpecs.serialNumber || `usb-${deviceSpecs.name}`;

      if (token === 'usb-pairing-token-bypass-for-local-mac-monitoring-disconnect') {
        const device = await this.prisma.device.findUnique({
          where: { serialNumber: serial },
        });

        if (device) {
          await this.prisma.device.update({
            where: { id: device.id },
            data: { status: 'OFFLINE' },
          });

          // Terminate active connection history
          const activeHistory = await this.prisma.connectionHistory.findFirst({
            where: { deviceId: device.id, disconnectedAt: null },
            orderBy: { connectedAt: 'desc' },
          });

          if (activeHistory) {
            const duration = Math.round((Date.now() - activeHistory.connectedAt.getTime()) / 1000);
            await this.prisma.connectionHistory.update({
              where: { id: activeHistory.id },
              data: {
                disconnectedAt: new Date(),
                duration,
              },
            });
          }

          await this.prisma.deviceEvent.create({
            data: {
              deviceId: device.id,
              type: 'DISCONNECTED',
              title: 'USB Device Disconnected',
              description: `USB device ${device.manufacturer} ${device.model} was disconnected from the Mac.`,
            },
          });
        }
        return { success: true };
      } else {
        // USB Connection
        const device = await this.prisma.device.upsert({
          where: { serialNumber: serial },
          update: {
            status: 'ONLINE',
            lastSeen: new Date(),
          },
          create: {
            name: deviceSpecs.name,
            manufacturer: deviceSpecs.manufacturer,
            model: deviceSpecs.model,
            deviceType: 'USB',
            os: deviceSpecs.os,
            osVersion: deviceSpecs.osVersion,
            serialNumber: serial,
            status: 'ONLINE',
            userId: activeUserId,
          },
        });

        // Track connection history
        const activeHistory = await this.prisma.connectionHistory.findFirst({
          where: { deviceId: device.id, disconnectedAt: null },
        });

        if (!activeHistory) {
          await this.prisma.connectionHistory.create({
            data: {
              deviceId: device.id,
              connectedAt: new Date(),
            },
          });
        }

        await this.prisma.deviceEvent.create({
          data: {
            deviceId: device.id,
            type: 'CONNECTED',
            title: 'USB Device Connected',
            description: `USB device ${device.manufacturer} ${device.model} connected to the Mac.`,
          },
        });

        return { success: true, deviceId: device.id };
      }
    }

    // Standard Wi-Fi pairing logic
    const pairing = await this.prisma.pairing.findUnique({
      where: { token },
    });

    if (!pairing) {
      throw new NotFoundException('Pairing token not found');
    }

    if (pairing.isUsed) {
      throw new BadRequestException('Pairing token already used');
    }

    if (new Date() > pairing.expiresAt) {
      throw new BadRequestException('Pairing token has expired');
    }

    // Upsert the device records
    const device = await this.prisma.device.upsert({
      where: { serialNumber: deviceSpecs.serialNumber || token },
      update: {
        name: deviceSpecs.name,
        manufacturer: deviceSpecs.manufacturer,
        model: deviceSpecs.model,
        os: deviceSpecs.os,
        osVersion: deviceSpecs.osVersion,
        ipAddress: deviceSpecs.ipAddress || '',
        status: 'ONLINE',
        lastSeen: new Date(),
      },
      create: {
        name: deviceSpecs.name,
        manufacturer: deviceSpecs.manufacturer,
        model: deviceSpecs.model,
        deviceType: 'WIRELESS',
        os: deviceSpecs.os,
        osVersion: deviceSpecs.osVersion,
        serialNumber: deviceSpecs.serialNumber || token,
        ipAddress: deviceSpecs.ipAddress || '',
        status: 'ONLINE',
        userId: activeUserId,
      },
    });

    // Mark pairing as used
    await this.prisma.pairing.update({
      where: { id: pairing.id },
      data: {
        isUsed: true,
        deviceId: device.id,
      },
    });

    // Create Connection History record
    await this.prisma.connectionHistory.create({
      data: {
        deviceId: device.id,
        connectedAt: new Date(),
      },
    });

    // Log a Device Event
    await this.prisma.deviceEvent.create({
      data: {
        deviceId: device.id,
        type: 'CONNECTED',
        title: 'Device Paired',
        description: `Device ${device.manufacturer} ${device.model} paired successfully over Wi-Fi.`,
      },
    });

    // Generate dedicated access token for the device
    const accessToken = await this.jwtService.signAsync({
      sub: device.id,
      userId: activeUserId,
      type: 'device',
    });

    return {
      success: true,
      deviceId: device.id,
      accessToken,
    };
  }

  private getLocalIp(): string {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name] || []) {
        // Skip over internal (i.e. 127.0.0.1) and non-ipv4 addresses
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return '127.0.0.1';
  }
}
