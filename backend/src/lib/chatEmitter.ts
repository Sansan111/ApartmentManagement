import { EventEmitter } from 'events';

interface ChatEvent {
  threadId: string;
  message: unknown;
}

class ChatEmitter extends EventEmitter {}
export const chatEmitter = new ChatEmitter();

export function emitMessage(event: ChatEvent) {
  chatEmitter.emit('message', event);
}
