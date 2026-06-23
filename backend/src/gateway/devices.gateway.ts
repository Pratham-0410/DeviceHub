import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class DevicesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join_device_room')
  handleJoinRoom(
    @MessageBody() deviceId: string,
    @ConnectedSocket() client: Socket,
  ) {
    client.join(`device:${deviceId}`);
    console.log(`Client ${client.id} joined room: device:${deviceId}`);
    return { status: 'joined', room: `device:${deviceId}` };
  }

  @SubscribeMessage('leave_device_room')
  handleLeaveRoom(
    @MessageBody() deviceId: string,
    @ConnectedSocket() client: Socket,
  ) {
    client.leave(`device:${deviceId}`);
    console.log(`Client ${client.id} left room: device:${deviceId}`);
    return { status: 'left', room: `device:${deviceId}` };
  }

  broadcastDeviceMetrics(deviceId: string, metrics: any) {
    this.server.to(`device:${deviceId}`).emit('device_live_metrics', {
      deviceId,
      ...metrics,
    });
  }

  broadcastDeviceStatus(deviceId: string, status: string) {
    this.server.emit('device_status_changed', {
      deviceId,
      status,
    });
  }

  broadcastDeviceEvent(deviceId: string, event: any) {
    this.server.to(`device:${deviceId}`).emit('device_event_logged', {
      deviceId,
      ...event,
    });
  }
}
