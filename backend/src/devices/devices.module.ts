import { Module as NestModule } from '@nestjs/common';
import { DevicesService } from './devices.service';
import { DevicesController } from './devices.controller';
import { PrismaService } from '../prisma.service';
import { AiModule } from '../ai/ai.module';

@NestModule({
  imports: [AiModule],
  providers: [DevicesService, PrismaService],
  controllers: [DevicesController],
  exports: [DevicesService],
})
export class DevicesModule {}
