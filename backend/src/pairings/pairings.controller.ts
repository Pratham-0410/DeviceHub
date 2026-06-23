import { Controller, Post, Body, UseGuards, Request } from '@nestjs/common';
import { PairingsService } from './pairings.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('pairings')
export class PairingsController {
  constructor(private pairingsService: PairingsService) {}

  @Post('initiate')
  @UseGuards(AuthGuard)
  async initiate(@Request() req) {
    const userId = req.user.sub;
    return this.pairingsService.initiate(userId);
  }

  @Post('handshake')
  async handshake(
    @Body()
    body: {
      token: string;
      userId: string;
      deviceSpecs: {
        name: string;
        manufacturer: string;
        model: string;
        os: string;
        osVersion: string;
        serialNumber?: string;
        ipAddress?: string;
      };
    },
  ) {
    return this.pairingsService.handshake(
      body.token,
      body.userId,
      body.deviceSpecs,
    );
  }
}
