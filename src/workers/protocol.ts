import type { Circuit } from '../quantum/circuit';
import type { Graph } from '../quantum/algorithms/maxcut';

export interface Requests {
  /** Laju galat logis untuk beberapa jarak kode dan beberapa laju galat fisik. */
  codeCurve: { distances: number[]; rates: number[]; trials: number; seed: number };
  noisyCounts: { circuit: Circuit; errorRate: number; shots: number; seed: number };
  qaoaLayers: { graph: Graph; layers: number };
}

export interface Responses {
  codeCurve: { distance: number; values: number[] }[];
  noisyCounts: Uint32Array;
  qaoaLayers: { angles: number[]; value: number }[];
}

export type RequestKind = keyof Requests;
export type RequestMessage = { [K in RequestKind]: { id: number; kind: K; payload: Requests[K] } }[RequestKind];
export type ResponseMessage = { id: number; result?: Responses[RequestKind]; error?: string };
