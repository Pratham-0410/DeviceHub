import { Controller, Get, Delete, Param, Query, UseGuards, Request } from '@nestjs/common';
import { DevicesService } from './devices.service';
import { AuthGuard } from '../auth/auth.guard';
import { AiService } from '../ai/ai.service';

@Controller('devices')
@UseGuards(AuthGuard)
export class DevicesController {
  constructor(
    private devicesService: DevicesService,
    private aiService: AiService,
  ) {}

  @Get()
  async getDevices(@Request() req) {
    const userId = req.user.sub;
    return this.devicesService.findAll(userId);
  }

  @Get(':id')
  async getDeviceDetails(@Param('id') id: string, @Request() req) {
    const userId = req.user.sub;
    return this.devicesService.findOne(id, userId);
  }

  @Delete(':id')
  async deleteDevice(@Param('id') id: string, @Request() req) {
    const userId = req.user.sub;
    return this.devicesService.delete(id, userId);
  }

  @Get(':id/metrics/history')
  async getMetricsHistory(
    @Param('id') id: string,
    @Query('limit') limit: string,
    @Request() req,
  ) {
    const userId = req.user.sub;
    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    return this.devicesService.getMetricsHistory(id, userId, parsedLimit);
  }

  @Get(':id/events')
  async getDeviceEvents(
    @Param('id') id: string,
    @Query('limit') limit: string,
    @Request() req,
  ) {
    const userId = req.user.sub;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    return this.devicesService.getDeviceEvents(id, userId, parsedLimit);
  }

  @Get(':id/insights')
  async getDeviceInsights(@Param('id') id: string, @Request() req) {
    const userId = req.user.sub;
    return this.aiService.generateInsights(id, userId);
  }

  @Get(':id/app-usage')
  async getDeviceAppUsage(@Param('id') id: string, @Request() req) {
    const userId = req.user.sub;
    return this.devicesService.getAppUsage(id, userId);
  }
}
