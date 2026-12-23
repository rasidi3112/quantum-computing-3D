import type { RequestMessage, ResponseMessage } from './protocol';
import { runTask } from './tasks';

self.addEventListener('message', (event: MessageEvent<RequestMessage>) => {
  const { id } = event.data;
  let response: ResponseMessage;
  try {
    response = { id, result: runTask(event.data) };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
