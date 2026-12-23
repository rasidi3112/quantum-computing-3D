import HeavyWorker from './heavy.worker?worker&inline';
import type { RequestKind, RequestMessage, Requests, ResponseMessage, Responses } from './protocol';
import { runTask } from './tasks';

interface Pending {
  readonly message: RequestMessage;
  readonly resolve: (value: never) => void;
  readonly reject: (error: Error) => void;
}

let worker: Worker | null = null;
/** Sebagian peramban menolak worker pada berkas yang dibuka langsung dari disk. */
let blocked = false;
let nextId = 1;
const pending = new Map<number, Pending>();

function settle({ id, result, error }: ResponseMessage): void {
  const entry = pending.get(id);
  pending.delete(id);
  if (error !== undefined) entry?.reject(new Error(error));
  else entry?.resolve(result as never);
}

/** Jalan cadangan: hitung di utas utama setelah peramban sempat menggambar status "menghitung". */
function runHere(message: RequestMessage): void {
  setTimeout(() => {
    try {
      settle({ id: message.id, result: runTask(message) });
    } catch (error) {
      settle({ id: message.id, error: error instanceof Error ? error.message : String(error) });
    }
  }, 40);
}

function connect(): Worker | null {
  if (worker || blocked) return worker;
  try {
    worker = new HeavyWorker();
  } catch {
    blocked = true;
    return null;
  }
  worker.addEventListener('message', (event: MessageEvent<ResponseMessage>) => settle(event.data));
  worker.addEventListener('error', () => {
    // Kesalahan hitungan sudah ditangkap di dalam worker, jadi ini berarti worker-nya sendiri gagal.
    blocked = true;
    worker = null;
    for (const { message } of pending.values()) runHere(message);
  });
  return worker;
}

/** Jalankan hitungan berat di luar utas antarmuka supaya animasi tetap mulus. */
export function compute<K extends RequestKind>(kind: K, payload: Requests[K]): Promise<Responses[K]> {
  const message = { id: nextId++, kind, payload } as RequestMessage;
  return new Promise<Responses[K]>((resolve, reject) => {
    pending.set(message.id, { message, resolve: resolve as (value: never) => void, reject });
    const target = connect();
    if (target) target.postMessage(message);
    else runHere(message);
  });
}
