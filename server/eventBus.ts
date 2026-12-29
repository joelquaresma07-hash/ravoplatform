import { EventEmitter } from 'node:events';

export interface LiveEventPayload {
  channel: 'autopilot' | 'gamelab';
  id: string;
  type: string;
  data: Record<string, unknown>;
  timestamp: string;
}

class RavoEventBus extends EventEmitter {
  emitLive(channel: 'autopilot' | 'gamelab', id: string, type: string, data: Record<string, unknown>) {
    const payload: LiveEventPayload = {
      channel,
      id,
      type,
      data,
      timestamp: new Date().toISOString(),
    };
    this.emit(`${channel}:${id}`, payload);
  }
}

export const eventBus = new RavoEventBus();
eventBus.setMaxListeners(200);
