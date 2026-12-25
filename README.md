<div align="center">

# Quantum Computing 3D

**Zoom 400 million times closer, from the lab down to the atoms inside a qubit.<br>Then solve six quantum problems, computed live in your browser.**

**[▶ Try it live in your browser](https://rasidi3112.github.io/quantum-computing-3D/)**

<a href="https://rasidi3112.github.io/quantum-computing-3D/"><img src="docs/media/demo.webp" width="860" alt="One continuous zoom from the lab, through the golden dilution fridge, the 16-qubit chip, a single qubit and its Josephson junction, down to the atoms. Then Grover search, Shor factoring, a hydrogen molecule and error correction."></a>

[Watch the video in full quality](https://rasidi3112.github.io/quantum-computing-3D/demo.mp4)

![3D with Three.js](https://img.shields.io/badge/3D-Three.js-c98a1f)
![Simulates up to 15 qubits](https://img.shields.io/badge/simulates-up%20to%2015%20qubits-3f78c4)
![English and Indonesian](https://img.shields.io/badge/languages-English%20%C2%B7%20Indonesia-4f8a5b)
![MIT license](https://img.shields.io/badge/license-MIT-6b7078)

</div>

## Seven scales, one zoom

| Lab | Fridge | Coldest stage | Chip | Qubit | Junction | Atoms |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/media/scale-1-lab.jpg" width="120" alt="Lab with control racks around the hanging fridge"> | <img src="docs/media/scale-2-fridge.jpg" width="120" alt="Dilution fridge with golden plates"> | <img src="docs/media/scale-3-stage.jpg" width="120" alt="Coldest stage with cables leading to the chip"> | <img src="docs/media/scale-4-chip.jpg" width="120" alt="16-qubit chip on its circuit board"> | <img src="docs/media/scale-5-qubit.jpg" width="120" alt="One transmon qubit with two metal pads"> | <img src="docs/media/scale-6-junction.jpg" width="120" alt="Two crossed aluminum strips forming a Josephson junction"> | <img src="docs/media/scale-7-atoms.jpg" width="120" alt="Aluminum atoms around a thin oxide layer"> |
| 3.5 m | 1.5 m | 36 cm | 2.2 cm | 1 mm | 0.8 µm | 8.5 nm |

## Six problems, computed live

| Entanglement | Grover search | Shor factoring |
|:---:|:---:|:---:|
| <img src="docs/media/entanglement.jpg" width="280" alt="Three Bloch spheres linked by golden arcs above two equal probability columns"> | <img src="docs/media/grover.jpg" width="280" alt="One tall golden column standing out among sixteen boxes"> | <img src="docs/media/shor.jpg" width="280" alt="Sharp colored peaks on a field of 4,096 amplitudes"> |
| **Hydrogen molecule** | **MaxCut with QAOA** | **Error correction** |
| <img src="docs/media/hydrogen.jpg" width="280" alt="Blue electron cloud around two protons"> | <img src="docs/media/maxcut.jpg" width="280" alt="Energy landscape with a path climbing to its peak"> | <img src="docs/media/error-correction.jpg" width="280" alt="Surface code lattice with two errors found and corrected"> |

You can also build your own circuit with up to 6 qubits and export it as OpenQASM 3.

<img src="docs/media/app.jpg" alt="The app: the dilution fridge in 3D with temperature labels, a scale ruler on the left and a short explanation on the right.">

## Run it

```bash
git clone https://github.com/rasidi3112/quantum-computing-3D.git
cd quantum-computing-3D
npm install
npm run dev
```

Needs Node 22.12+ and a browser with WebGL 2. `npm run build` creates a single HTML file that works offline.

**Drag** to rotate · **scroll** to zoom · **F** for full screen · **EN / ID** to switch language

## Is it accurate?

- It is a simulation that runs on your device, not a connection to a quantum computer.
- `npm run check` tests it against formulas and published values.
- The app says what is simplified and lists its sources.

## License

[MIT](LICENSE)
