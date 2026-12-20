import type { Circuit, GateOp } from './circuit';

function formatAngle(angle: number): string {
  for (const denominator of [1, 2, 3, 4, 6, 8, 16, 32]) {
    const numerator = (angle / Math.PI) * denominator;
    const rounded = Math.round(numerator);
    if (rounded !== 0 && Math.abs(numerator - rounded) < 1e-9) {
      const head = rounded === 1 ? 'pi' : rounded === -1 ? '-pi' : `${rounded}*pi`;
      return denominator === 1 ? head : `${head}/${denominator}`;
    }
  }
  return String(Number(angle.toFixed(10)));
}

function gateLine(op: GateOp): string {
  const modifier = op.controls.length === 0 ? '' : op.controls.length === 1 ? 'ctrl @ ' : `ctrl(${op.controls.length}) @ `;
  const parameter = op.angle === undefined ? '' : `(${formatAngle(op.angle)})`;
  const operands = [...op.controls, op.target].map((q) => `q[${q}]`).join(', ');
  const line = `${modifier}${op.gate}${parameter} ${operands};`;
  return op.ifBit === undefined ? line : `if (c[${op.ifBit}]) { ${line} }`;
}

/** Ekspor ke OpenQASM 3 supaya sirkuitnya bisa dijalankan di perangkat atau simulator lain. */
export function toOpenQasm(circuit: Circuit): string {
  const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";', '', `qubit[${circuit.qubits}] q;`];
  if (circuit.bits > 0) lines.push(`bit[${circuit.bits}] c;`);
  lines.push('');
  for (const op of circuit.ops) {
    switch (op.kind) {
      case 'gate':
        lines.push(gateLine(op));
        break;
      case 'swap':
        lines.push(`swap q[${op.a}], q[${op.b}];`);
        break;
      case 'zz':
        lines.push(`cx q[${op.a}], q[${op.b}];`, `rz(${formatAngle(op.angle)}) q[${op.b}];`, `cx q[${op.a}], q[${op.b}];`);
        break;
      case 'measure':
        lines.push(`c[${op.bit}] = measure q[${op.qubit}];`);
        break;
      default:
        throw new Error(`Operasi "${op.kind}" adalah blok tingkat tinggi dan tidak punya bentuk OpenQASM langsung`);
    }
  }
  return `${lines.join('\n')}\n`;
}
