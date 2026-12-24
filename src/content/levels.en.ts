import type { LevelId } from '../world/scales';
import type { LevelContent } from './levels';

export const levelsEn: Record<LevelId, LevelContent> = {
  lab: {
    title: 'The quantum computer is small. Its fridge is big.',
    size: 'Field of view: 3.5 meters',
    lead: 'That hanging gold structure is not the processor. It is the cooling machine. The processor is a chip about as wide as a fingernail, at the very bottom.',
    body: [
      'The racks around it shape microwave pulses, send them down the cables, and listen for the replies. Every instruction to a qubit is a pulse like that.',
    ],
    facts: [
      ['≈ 5 GHz', 'pulse frequency that controls a qubit, a neighbor of Wi-Fi'],
      ['16 + 16', 'input and output lines used by this 16-qubit chip'],
    ],
    honest: 'The room layout is simplified. A real lab is brighter and far more crowded with cables.',
    sources: ['krinner'],
  },
  kriostat: {
    title: 'The lower you go, the colder it gets',
    size: 'About 1.3 meters tall',
    lead: 'Five plates bring the temperature down from room temperature to a few millikelvin, more than a hundred times colder than outer space.',
    body: [
      'Why so cold? One 5 GHz photon carries as much energy as heat at 0.24 kelvin. If the chip were warmer than that, heat alone could flip the qubits and ruin the calculation.',
      'The top two stages are cooled by a pulse tube cooler filled with helium gas. The rest use a mixture of helium-3 and helium-4: as helium-3 dissolves into helium-4, it absorbs heat.',
    ],
    facts: [
      ['0.006 K', 'lowest plate of an empty fridge; in use it usually stays below 0.02 K'],
      ['0.24 K', 'heat equivalent of a single 5 GHz qubit photon'],
    ],
    honest: 'In operation, all of this is closed inside metal cans and a vacuum. There is no fog and nothing glows. Press "Shields" to see it closed.',
    sources: ['krinner'],
  },
  sampel: {
    title: 'Sixteen cables pick up the signal',
    size: 'Field of view: 36 centimeters',
    lead: 'The chip is bolted to a gold-plated copper mount. The copper carries heat away, and the gold keeps the contact surfaces free of corrosion.',
    body: [
      'Each cable passes through a circulator, a kind of one-way roundabout for microwaves. The incoming pulse continues to the chip. Its reflection, which carries the readout, is turned toward the amplifier.',
      'On the way in, the signal is deliberately weakened a million times, so thermal noise from room temperature dies out before it reaches the chip.',
    ],
    facts: [
      ['60 dB', 'input attenuation: 20 dB on each of three plates, one millionth of the power in total'],
      ['40 dB', 'first amplification of the output line, on the 2.9 K plate'],
    ],
    honest: 'In a real machine this part is also wrapped in a magnetic shield. Here it is left open so you can see the chip.',
    sources: ['krinner'],
  },
  chip: {
    title: 'A 16-qubit chip',
    size: 'The chip measures 18 × 11.4 millimeters',
    lead: 'The sixteen dark squares are the qubits. The winding lines between them are resonators, like strings tuned to different notes.',
    body: [
      'The length of each line sets its note. The 9.5 mm couplers between qubits resonate at 6.3 GHz. In this model the length of every line is calculated from that formula, not drawn by eye.',
      'Two qubits influence each other through these couplers, and that is where two-qubit gates happen.',
    ],
    facts: [
      ['16', 'transmons, each with its own readout resonator'],
      ['22', 'coupling resonators, forming a 2\u00a0×\u00a08 ladder'],
    ],
    honest: 'The ladder layout follows IBM\'s 16-qubit processor (ibmqx5). The exact dimensions are our own design, not a copy of a particular chip.',
    sources: ['transmon'],
  },
  transmon: {
    title: 'One qubit is one electrical circuit',
    size: 'The qubit is 0.65 millimeters wide',
    lead: 'Not a particle, not a spinning ball. Two metal pads, with one tiny junction between them.',
    body: [
      'Charge swings back and forth between the two pads. Quantum mechanics says the energy of that swing comes in steps. The two lowest steps are used as 0 and 1.',
      'In an ordinary swing the steps are evenly spaced, so 0 and 1 cannot be singled out. The junction in the middle makes the spacing uneven. Without it, this would not be a qubit.',
    ],
    facts: [
      ['> 1 ms', 'transmon lifetime already reached in the lab (Princeton, 2025)'],
    ],
    honest: 'The tiny dots in the metal exist on real chips: they are holes that trap magnetic vortices. We added contrast to the colors to make the parts easier to tell apart.',
    sources: ['transmon', 'princeton'],
  },
  sambungan: {
    title: 'Josephson junction',
    size: 'Field of view: 0.8 micrometers',
    lead: 'Two aluminum fingers cross each other. Between them is an oxide layer only one to two nanometers thick.',
    body: [
      'In a superconductor, electrons pair up and move as one shared wave. That wave passes through the oxide with no electrical resistance. The current depends on the phase difference between the two sides, and that is what makes the energy steps of the qubit uneven.',
    ],
    facts: [
      ['1–2 nm', 'oxide thickness, which varies across the junction'],
      ['< 10%', 'of the junction area carries most of the current'],
    ],
    honest: 'At this scale visible light is too coarse to form an image. Real pictures come from electron microscopes. The colors here are markers, and the front half is cut away to show the layers.',
    sources: ['zeng'],
  },
  atom: {
    title: 'A wall a few atoms thick',
    size: 'Field of view: 8.5 nanometers',
    lead: 'Top and bottom: aluminum, with its atoms in neat rows. Middle: oxide, with its atoms in disorder. Red is oxygen.',
    body: [
      'In everyday physics, an electron cannot get past this wall. In quantum mechanics its wave does not stop abruptly, it fades. Because the wall is so thin, some of the wave is left on the other side. That remainder carries the current.',
      'Press "Wave" to see it, then change the phase difference.',
    ],
    facts: [
      ['0.405 nm', 'lattice constant of the aluminum crystal'],
      ['≈ 1.5 nm', 'thickness of the barrier you see'],
    ],
    honest: 'The atom positions are generated from the crystal structure of aluminum and the bond lengths of the oxide, not taken from a photo. An electron pair is hundreds of nanometers in size, far bigger than this picture, so we draw it as a wave, not as a ball that jumps across.',
    sources: ['zeng'],
  },
};
