import { Module, Global } from '@nestjs/common';
import { DevicesGateway } from './devices.gateway';

@Global()
@Module({
  providers: [DevicesGateway],
  exports: [DevicesGateway],
})
export class GatewayModule {}
