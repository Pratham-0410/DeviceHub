import { Module } from '@nestjs/common';
import { PairingsService } from './pairings.service';
import { PairingsController } from './pairings.controller';
import { PrismaService } from '../prisma.service';

@Module({
  providers: [PairingsService, PrismaService],
  controllers: [PairingsController],
  exports: [PairingsService],
})
export class PairingsModule {}
