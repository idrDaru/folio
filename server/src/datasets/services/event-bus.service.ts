import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { IDatasetEventBusPayloadMap } from '../interface/event-bus-service.interface';

@Injectable()
export class EventBusService {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  emit<K extends keyof IDatasetEventBusPayloadMap>(
    key: K,
    payload: IDatasetEventBusPayloadMap[K],
  ) {
    this.eventEmitter.emit(key, payload);
  }
}
