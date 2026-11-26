import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Socket } from 'socket.io';

@WebSocketGateway({ transports: ['websocket'] })
export class AppGateway {
  @SubscribeMessage('echo')
  handleEcho(
    @MessageBody() payload: unknown,
    @ConnectedSocket() client: Socket,
  ): void {
    client.emit('echo', payload);
  }
}