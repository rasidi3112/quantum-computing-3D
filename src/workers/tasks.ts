import { optimizeLayers } from '../quantum/algorithms/maxcut';
import { SurfaceCode } from '../quantum/algorithms/surfaceCode';
import { createRng } from '../quantum/rng';
import { sampleNoisy } from '../quantum/sampling';
import type { RequestKind, RequestMessage, Responses } from './protocol';

/** Isi hitungan beratnya; dipakai worker, dan utas utama bila worker tidak tersedia. */
export function runTask(message: RequestMessage): Responses[RequestKind] {
  switch (message.kind) {
    case 'codeCurve': {
      const { distances, rates, trials, seed } = message.payload;
      return distances.map((distance) => {
        const code = new SurfaceCode(distance);
        return { distance, values: rates.map((rate, i) => code.logicalErrorRate(rate, trials, createRng(seed + distance * 1000 + i))) };
      });
    }
    case 'noisyCounts': {
      const { circuit, errorRate, shots, seed } = message.payload;
      return sampleNoisy(circuit, errorRate, shots, createRng(seed));
    }
    case 'qaoaLayers':
      return optimizeLayers(message.payload.graph, message.payload.layers);
  }
}
