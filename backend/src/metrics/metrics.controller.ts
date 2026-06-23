import { Controller, Post, Body, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('metrics')
export class MetricsController {
  constructor(private metricsService: MetricsService) {}

  @Post('update')
  @UseGuards(AuthGuard)
  async updateMetrics(
    @Request() req,
    @Body()
    body: {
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
    // Validate that the request originates from a registered device token
    if (req.user.type !== 'device') {
      throw new ForbiddenException('Only registered companion devices can upload metrics');
    }
    const deviceId = req.user.sub;
    return this.metricsService.updateMetrics(deviceId, body);
  }
}
