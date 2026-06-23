import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { MetricsModule } from './metrics/metrics.module';
import { PairingsModule } from './pairings/pairings.module';
import { GatewayModule } from './gateway/gateway.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    DevicesModule,
    MetricsModule,
    PairingsModule,
    GatewayModule,
  ],
})
export class AppModule {}
