# NOCTHERIS

> **A unified monorepo uniting three independent, interactive 3D scientific and engineering universes.**

NOCTHERIS brings together **FORGEXIN** (mechanical engineering), **NEBURION** (astronomy & astrophysics), and **CORVANT** (human anatomy) under a single repository while keeping every universe completely self-contained, independently editable, and runnable on its own stack.

---

## Repository Structure

```text
NOCTHERIS/
├── FORGEXIN/          # The Interactive Universe of Mechanical Engineering
├── NEBURION/          # Beyond What We Know — 3D Astronomy & Astrophysics
├── CORVANT/           # The Human Atlas — 3D Human Anatomy
├── .gitignore         # Monorepo-level ignore rules
└── README.md          # This file
```

---

## The Three Universes

| Project | Domain | Summary | Core Stack |
| --- | --- | --- | --- |
| [**FORGEXIN**](./FORGEXIN/) | Mechanical Engineering | 20 procedurally generated 3D mechanisms across 9 engineering domains with real-time analytical kinematic solvers, digital twin failure simulation, and an interactive tutorial sandbox. | Next.js 16.5, React 19.3, TypeScript 5, Three.js 0.187, React Three Fiber, Drei, Tailwind CSS v4, Zustand, Vitest |
| [**NEBURION**](./NEBURION/) | Astronomy & Astrophysics | Scientifically grounded 3D digital universe with 60 celestial destinations, a live J2000.0 Keplerian Solar System simulator, planetary interior cutaways, stellar evolution H-R lab, cosmic physics lab, timeline, and mission explorer. | Next.js 16.5, React 19.3, TypeScript 5.8, Three.js 0.187, React Three Fiber, Drei, Tailwind CSS v4, Framer Motion, Recharts, Zod, Zustand, Vitest |
| [**CORVANT**](./CORVANT/) | Human Anatomy | Interactive 3D human anatomy platform featuring 10 spatially aligned anatomical layers, 11 organ systems, Z-Anatomy `.glb` models with Draco compression, an 8-level femur hierarchy, multi-scale microscopic explorer, physiology & biomechanics labs, medical imaging studio, knowledge graph, and contextual AI anatomy assistant. | Next.js 15.2, React 19.0, TypeScript 5.8, Three.js 0.174, React Three Fiber, Drei, Tailwind CSS v3, Vitest, Playwright |

---

### 1. FORGEXIN (`FORGEXIN/`)

*The Interactive Universe of Mechanical Engineering*

- **20 procedurally synthesized 3D mechanisms** across 9 engineering domains (built mathematically with Three.js `BufferGeometry` rather than opaque downloaded models).
- **Analytical kinematic solvers** running live in the browser — from planetary gear ratios to slider-crank combustion kinematics.
- **Digital twin failure simulation** and an **interactive tutorial sandbox**.
- Documentation: [FORGEXIN README](./FORGEXIN/README.md) · [Architecture](./FORGEXIN/ARCHITECTURE.md)

### 2. NEBURION (`NEBURION/`)

*Beyond What We Know*

- **60 interconnected celestial destinations** spanning the Solar System, nearby stars, exoplanets, nebulae, black holes, galaxies, spacecraft missions, and the cosmic web.
- **Live J2000.0 Keplerian ephemeris** Solar System simulator with orbital playback controls, moons, and explicit scale disclaimers.
- **Interactive scientific labs**: Planetary Interior Explorer, Stellar Evolution Lab (with Hertzsprung–Russell diagram), and Cosmic Physics Lab (orbital dynamics, eclipses, tidal forces, and gravitational lensing).
- **Cosmic Timeline** (12 epochs across 13.787 billion years), **Mission Explorer**, and transparent **Methodology & Citations**.
- Documentation: [NEBURION README](./NEBURION/README.md) · [Architecture](./NEBURION/docs/ARCHITECTURE.md)

### 3. CORVANT (`CORVANT/`)

*The Human Atlas*

- **Central 3D Human Atlas** with 10 spatially aligned layers, anatomical viewpoints, isolation, transparency, exploded anatomy, and sagittal/coronal/transverse clipping planes.
- **11 major human organ systems** and bundled Z-Anatomy `.glb` 3D assets with Draco decoder files under `CORVANT/public/`.
- **Deep multi-scale exploration**: 8-level femur reference hierarchy and microscopic tissue chains.
- **Interactive labs & tools**: Physiology Laboratory, ROM-constrained Biomechanics Laboratory, schematic Medical Imaging Studio, Knowledge Graph catalogue, synonym-aware search, contextual AI anatomy assistant (see `CORVANT/.env.example`), and Learning Center.
- Documentation: [CORVANT README](./CORVANT/README.md) · [Development Status](./CORVANT/CORVANT_DEVELOPMENT_STATUS.md) · [Architecture](./CORVANT/docs/ARCHITECTURE.md)

---

## Independent Monorepo Design

NOCTHERIS intentionally does **not** include a root `package.json` or workspace dependency hoisting. Each project keeps its own:

- `package.json` and `package-lock.json`
- Framework, 3D engine, and CSS versions (for example, `CORVANT` uses Next.js 15.2 / Three.js 0.174 / Tailwind CSS v3, while `FORGEXIN` and `NEBURION` use Next.js 16.5 / Three.js 0.187 / Tailwind CSS v4)
- Configuration files (`tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, test and lint configs)
- Assets, documentation, and local `.gitignore`

This guarantees that dependencies, builds, and edits in one universe never overwrite or interfere with the others.

---

## Quick Start

Run any universe independently from its own folder:

```bash
# Choose one: FORGEXIN, NEBURION, or CORVANT
cd FORGEXIN
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Verification Commands

| Project | Typecheck | Lint | Unit Tests | Production Build | E2E Tests |
| --- | --- | --- | --- | --- | --- |
| **FORGEXIN** | `npm run typecheck` | — | `npm test` | `npm run build` | — |
| **NEBURION** | `npm run typecheck` | `npm run lint` | `npm test` | `npm run build` | — |
| **CORVANT** | `npm run typecheck` | `npm run lint` | `npm test` | `npm run build` | `npm run test:e2e` |

Run each command from inside that project's directory (e.g., `cd CORVANT && npm run typecheck && npm run lint && npm test`).

---

## Original Repositories

Each project originated from its standalone repository (preserved untouched):

- **FORGEXIN**: https://github.com/S-T-HARINI/Forgexin
- **NEBURION**: https://github.com/S-T-HARINI/NEBURION
- **CORVANT**: https://github.com/S-T-HARINI/Corvant
