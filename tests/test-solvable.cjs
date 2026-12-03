/* node tests/test-solvable.cjs [--seeds N] [--out failures.json]
 * Every scramble the game deals must be a real sequence of layer turns that
 * leaves the cube scrambled, each move must turn the layer its name says by
 * the amount its name says, and the game's solved check must accept every
 * solved cube and nothing one turn away. web/script.js runs unchanged in a
 * node:vm context with the repository's own web/vendor/three.min.js: the
 * game's own Cube, Controls and Scrambler build the pieces, deal the
 * scramble (Math.random replaced by a seeded source) and turn the layers.
 * Animation tweens finish at once; rendering, pointer input, sound, storage
 * and the native shell are not run. My own sticker model (integer positions
 * and normals, quarter turns, written from scratch) judges the results, and
 * never calls the game's solved check.
 *
 *   - for sizes 2 to 5 and difficulties 0 to 2, seeds 1 to N: the scramble
 *     uses only the faces and modifiers the generator allows, has the length
 *     the settings show, and never repeats a face letter within two moves;
 *   - meaning: each move turns the layer standard notation names (X a
 *     quarter turn clockwise looking at face X, X' back, X2 a half turn;
 *     lowercase on 4x4 and 5x5 the slice just inside X) by that amount;
 *   - legal turns: every piece ends on a lattice position with a
 *     quarter-turn rotation; applying the game's own layer turns to my model
 *     gives the game's stickers, and the inverse turns, through my model and
 *     through the game's own turn path, give back the solved cube;
 *   - never solved: no scramble leaves the cube solved, by my model or by
 *     the game's check (the counts are printed either way). Four 2x2 deals
 *     that do (listed in REGRESSION) always run;
 *   - the solved check: after every turn of every scramble and inverse, the
 *     game's check and mine agree; the solved cube is accepted in all 24
 *     whole-cube orientations (turned with the game's own whole-cube move
 *     and by rotating the cube object, half of them with the cube's parents
 *     tilted off the axes as on the title screen), and every single quarter
 *     or half turn of every layer a player can turn, from four orientations
 *     (two tilted), is rejected;
 *   - the game's five built-in themes each give the six faces six different
 *     colors (the check compares colors only; see below);
 *   - deterministic: a second process deals the same scrambles and the same
 *     piece positions and rotations.
 *
 * On 4x4 and 5x5 I also print what the check does when two centers of the
 * same color trade places: it calls the cube solved, because it compares
 * sticker colors, not piece identity. That matches how a real cube looks.
 * Not checked: colors a player sets in the theme editor (two equal face
 * colors would let the check pass a cube that is not solved), the drawing,
 * drag input, and how hard a scramble is to solve. The default N is 10;
 * the full audit ran --seeds 2000 (24,000 scrambles, about 12 minutes).
 */
'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const axes = ['x', 'y', 'z'];
const sizes = [2, 3, 4, 5];
const difficulties = [0, 1, 2];
const halfPi = Math.PI / 2;
const epsilon = 1e-6;
const colors = { L: 0x112233, R: 0x223344, D: 0x334455, U: 0x445566,
  B: 0x556677, F: 0x667788, P: 0x101010 };
const faces = { L: [0, -1], R: [0, 1], D: [1, -1], U: [1, 1], B: [2, -1], F: [2, 1] };

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const noop = () => {};
const web = path.resolve(__dirname, '../web');
const context = vm.createContext({
  window: { addEventListener: noop },
  document: { addEventListener: noop, querySelectorAll: () => [] },
  navigator: { userAgent: '' },
  localStorage: {},
  requestAnimationFrame: noop,
});
vm.runInContext(readFileSync(path.join(web, 'vendor/three.min.js'), 'utf8'), context);
const script = readFileSync(path.join(web, 'script.js'), 'utf8');
const bootstrap = 'window.game = new Game();';
assert.equal(script.split(bootstrap).length, 2, 'expected exactly one game bootstrap');
vm.runInContext(script.replace(bootstrap, '') + `
  Tween = class {
    constructor(options) {
      options.onUpdate({ delta: 1, value: 1 });
      options.onComplete();
    }
    stop() {}
  };
  RoundedBoxGeometry = THREE.BufferGeometry;
  RoundedPlaneGeometry = () => new THREE.BufferGeometry();
  Controls.prototype.initDraggable = () => {};
  globalThis.gameCode = { Cube, Controls, Scrambler, Game, Themes, THREE };
`, context, { filename: 'web/script.js' });
const { Cube, Controls, Scrambler, Game, Themes, THREE } = context.gameCode;

function makeGame(size) {
  const game = Object.create(Game.prototype);
  game.world = { scene: new THREE.Group() };
  game.storage = { saveGame: noop };
  game.announce = noop;
  game.themes = { getColors: () => colors };
  game.cube = new Cube(game);
  game.cube.size = size;
  game.controls = new Controls(game);
  game.scrambler = new Scrambler(game);
  game.cube.init();
  game.controls.enabled = true;
  return game;
}

function reset(game) {
  game.cube.reset();
  for (const piece of game.cube.pieces) {
    piece.position.copy(piece.userData.start.position);
    piece.rotation.copy(piece.userData.start.rotation);
    piece.scale.set(1, 1, 1);
  }
}

function mod4(turns) {
  return ((turns % 4) + 4) % 4;
}

function unit(axis, sign = 1) {
  const vector = [0, 0, 0];
  vector[axis] = sign;
  return vector;
}

// Coordinates are twice their distance from the center in cubie widths.
function solvedStickers(size) {
  const stickers = [];
  const limit = size - 1;
  for (const [face, [axis, sign]] of Object.entries(faces)) {
    for (let a = -limit; a <= limit; a += 2) {
      for (let b = -limit; b <= limit; b += 2) {
        const p = unit(axis, sign * limit);
        p[(axis + 1) % 3] = a;
        p[(axis + 2) % 3] = b;
        stickers.push({ p, n: unit(axis, sign), c: colors[face] });
      }
    }
  }
  return stickers;
}

function rotate(vector, axis, turns) {
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  for (let count = mod4(turns); count > 0; count--) {
    [vector[a], vector[b]] = [-vector[b], vector[a]];
  }
}

function turn(stickers, { axis, row, turns }) {
  if (!turns) return;
  for (const { p, n } of stickers) {
    if (p[axis] !== row) continue;
    rotate(p, axis, turns);
    rotate(n, axis, turns);
  }
}

function standardMove(size, name) {
  const letter = name[0];
  const [axis, sign] = faces[letter.toUpperCase()];
  const distance = size - 1 - (letter === letter.toLowerCase() ? 2 : 0);
  const turns = -sign * (name[1] === '2' ? 2 : name[1] === "'" ? -1 : 1);
  return { axis, row: sign * distance, turns };
}

function stickerKey({ p, n, c }) {
  return `${p}/${n}/${c}`;
}

function stateKey(stickers) {
  return stickers.map(stickerKey).sort().join(';');
}

function isSolved(stickers, size) {
  const faceColors = Array(6);
  const counts = Array(6).fill(0);
  const limit = size - 1;
  for (const { p, n, c } of stickers) {
    const axis = n.findIndex(value => value !== 0);
    if (axis < 0 || p[axis] !== n[axis] * limit) return false;
    const face = 2 * axis + (n[axis] > 0 ? 1 : 0);
    if (counts[face] && faceColors[face] !== c) return false;
    faceColors[face] = c;
    counts[face]++;
  }
  return counts.every(count => count === size * size) && new Set(faceColors).size === 6;
}

function allCornersOriented(stickers, size) {
  const limit = size - 1;
  return stickers.every(({ p, n, c }) =>
    (c !== colors.U && c !== colors.D) ||
    !p.every(coordinate => Math.abs(coordinate) === limit) || Math.abs(n[1]) === 1);
}

const vector = new THREE.Vector3();
const localNormal = new Map();

function integerVector(v) {
  return v.toArray().map(value => Math.round(value) || 0);
}

// A cubie and its stickers are measured in cube-local coordinates. A
// viewing rotation moves the local frame along with all its stickers.
function readStickers(game) {
  return game.cube.edges.map(edge => {
    const piece = edge.parent;
    let normal = localNormal.get(edge);
    if (!normal) {
      normal = new THREE.Vector3(0, 0, 1).applyQuaternion(edge.quaternion);
      localNormal.set(edge, normal);
    }
    return {
      p: integerVector(vector.copy(piece.position).multiplyScalar(6)),
      n: integerVector(vector.copy(normal).applyQuaternion(piece.quaternion)),
      c: edge.material.color.getHex(),
    };
  });
}

function axisBasis(quaternion, errors) {
  const basis = axes.map((_, axis) => {
    vector.set(...unit(axis)).applyQuaternion(quaternion);
    const rounded = integerVector(vector);
    if (errors && (rounded.reduce((sum, value) => sum + Math.abs(value), 0) !== 1 ||
        axes.some((key, index) => Math.abs(vector[key] - rounded[index]) > epsilon))) {
      errors.push('orientation is off the quarter-turn grid');
    }
    return rounded;
  });
  return basis.join('/');
}

function readPoses(game, check = noop) {
  const size = game.cube.size;
  const occupied = new Set();
  return game.cube.pieces.map(piece => {
    const errors = [];
    vector.copy(piece.position).multiplyScalar(6);
    const p = integerVector(vector);
    const key = p.join(',');
    if (piece.parent !== game.cube.object) errors.push('piece is detached');
    if (p.some((value, index) => !Number.isFinite(vector[axes[index]]) || Math.abs(value) >= size ||
        (value + size - 1) % 2 !== 0 || Math.abs(value - vector[axes[index]]) > epsilon)) {
      errors.push('position is off the lattice');
    }
    if (occupied.has(key)) errors.push('position is occupied twice');
    occupied.add(key);
    const rotation = axisBasis(piece.quaternion, errors);
    check(errors, piece.name, key);
    return `${piece.name}:${key}:${rotation}`;
  });
}

function fingerprint(game, poses) {
  return createHash('sha256').update(JSON.stringify([
    game.scrambler.moves, poses, stateKey(readStickers(game)),
  ])).digest('hex');
}

function deal(game, difficulty, seed) {
  context.random = seededRandom(seed);
  vm.runInContext('Math.random = random', context);
  game.scrambler.dificulty = difficulty;
  game.doScramble();
}

function gameSolved(game) {
  let solved = false;
  game.controls.onSolved = () => { solved = true; };
  game.controls.checkIsSolved();
  return solved;
}

// getLayer uses rounded selector coordinates rather than cubie widths.
function convertedTurn(size, move) {
  const axis = axes.indexOf(move.axis);
  const scalar = { 2: 6, 3: 3, 4: 4, 5: 3 }[size];
  for (let row = 1 - size; row < size; row += 2) {
    if (Math.round(row * scalar / 6) === move.position[move.axis]) {
      return { axis, row, turns: Math.round(move.angle / halfPi) };
    }
  }
  throw new Error(`converted move ${move.name} selects no lattice row`);
}

function notationChecks(game, report) {
  const { size } = game.cube;
  const { moves, scrambleLength, dificulty } = game.scrambler;
  const alphabet = size < 4 ? /^[UDLRFB]['2]?$/ : /^[UuDdLlRrFfBb]['2]?$/;
  report(moves.length === scrambleLength[size][dificulty], 'notation-length', 'deal',
    `got ${moves.length}, expected ${scrambleLength[size][dificulty]}`);
  moves.forEach((name, index) => {
    const label = `${index + 1}:${name}`;
    report(alphabet.test(name), 'notation-token', label, 'face or modifier is outside the generator alphabet');
    report(name[0] !== moves[index - 1]?.[0] && name[0] !== moves[index - 2]?.[0],
      'notation-repeat', label, 'face letter repeats within two moves');
  });
}

function selectorForRow(game, axis, row) {
  const piece = game.cube.pieces.find(candidate =>
    Math.round(candidate.position.getComponent(axis) * 6) === row &&
    candidate.userData.edges.length > 0);
  assert(piece, 'expected a visible cubie on the requested layer');
  game.controls.dragIntersect = { object: piece.userData.cube };
  game.controls.flipAxis = new THREE.Vector3(...unit(axis));
  return game.controls.getLayer(false);
}

function playerTurn(game, axis, row, turns) {
  const controls = game.controls;
  controls.selectLayer(selectorForRow(game, axis, row));
  let solved = false;
  controls.onSolved = () => { solved = true; };
  controls.rotateLayer(turns * halfPi, false, () => controls.checkIsSolved());
  return solved;
}

function compareDetector(game, at, report, detector = gameSolved(game)) {
  const independent = isSolved(readStickers(game), game.cube.size);
  report(independent === detector, 'detector-disagreement', at,
    `game solved=${detector}, sticker solved=${independent}`);
  return { independent, detector };
}

// The rows are sequences of world-axis quarter turns, discovered by walking
// the cube's orientation group. Each signature describes where its axes point.
function orientations() {
  const queue = [[]];
  const seen = new Set();
  const result = [];
  for (let index = 0; index < queue.length; index++) {
    const steps = queue[index];
    const basis = [unit(0), unit(1), unit(2)];
    for (const axis of steps) for (const v of basis) rotate(v, axis, 1);
    const key = basis.join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ steps, key });
    for (let axis = 0; axis < 3; axis++) queue.push([...steps, axis]);
  }
  assert.equal(result.length, 24);
  return result;
}

function orient(game, steps, viaControls) {
  for (const axis of steps) {
    const direction = new THREE.Vector3(...unit(axis));
    if (viaControls) {
      game.controls.flipAxis = direction;
      game.controls.rotateCube(halfPi, noop);
    } else {
      game.cube.object.rotateOnWorldAxis(direction, halfPi);
    }
  }
}

// Tilt the parents of the cube object off the axes, as the title screen and a
// drag do, or set them straight again. The solved check should not care.
function tilt(game, on) {
  game.cube.animator.rotation.set(on ? -Math.PI / 3 : 0, on ? 0.4 : 0, on ? 0.2 : 0);
  game.cube.holder.rotation.set(0, on ? 0.7 : 0, 0);
  game.cube.holder.updateMatrixWorld(true);
}

function detectorProbes(game, report) {
  const size = game.cube.size;
  const views = orientations();
  for (const viaControls of [true, false]) {
    for (const [index, { steps, key }] of views.entries()) {
      reset(game);
      const tilted = index % 2 === 1;
      const label = `${viaControls ? 'rotateCube' : 'object'}:${steps.map(i => axes[i]).join('') || 'identity'}${tilted ? ':tilted' : ''}`;
      orient(game, steps, viaControls);
      tilt(game, tilted);
      report(axisBasis(game.cube.object.quaternion) === key,
        'whole-cube-orientation', label, 'object did not reach the requested orientation');
      const { detector } = compareDetector(game, label, report);
      report(detector, 'detector-rejects-solved', label, 'game rejected the solved cube');
    }
  }

  for (const [view, { steps }] of views.filter((_, index) => [0, 1, 5, 13].includes(index)).entries()) {
    for (let axis = 0; axis < 3; axis++) {
      for (let row = 1 - size; row < size; row += 2) {
        for (const turns of [-1, 1, 2]) {
          reset(game);
          orient(game, steps, true);
          tilt(game, view % 2 === 1);
          const label = `view=${steps.map(i => axes[i]).join('') || 'identity'}${view % 2 ? ':tilted' : ''},axis=${axes[axis]},row=${row},turns=${turns}`;
          const detected = playerTurn(game, axis, row, turns);
          const { independent } = compareDetector(game, label, report, detected);
          const expected = solvedStickers(size);
          turn(expected, { axis, row, turns });
          report(stateKey(readStickers(game)) === stateKey(expected), 'player-turn-state', label,
            'the player path produced different stickers from the requested quarter turn');
          report(!independent, 'near-miss-unchanged', label, 'player turn left uniform sticker faces');
          report(!detected, 'detector-accepts-near-miss', label, 'game accepted a single-layer turn');
        }
      }
    }
  }

  if (size >= 4) {
    reset(game);
    const [a, b] = game.cube.pieces.filter(piece => piece.userData.edges.join('') === 'U');
    const before = stateKey(readStickers(game));
    const position = a.position.clone();
    a.position.copy(b.position);
    b.position.copy(position);
    report(before === stateKey(readStickers(game)), 'identity-probe-setup', 'swap:U-centers',
      'swapping two matching centers changed the visible stickers');
    const { detector } = compareDetector(game, 'swap:U-centers', report);
    console.log(`INFO size=${size} swapped U centers: detector=${detector ? 'solved (accepts matching colors across piece identities)' : 'unsolved (rejects matching colors when these identities are swapped)'}`);
  }
}

function auditScramble(game, difficulty, seed, report, stats, logMeaning) {
  const size = game.cube.size;
  const controls = game.controls;
  const actual = [];
  const converted = [];
  const rotateLayer = controls.rotateLayer;
  const rotateOnAxis = controls.group.rotateOnAxis;
  let applied;
  controls.group.rotateOnAxis = function (direction, angle) {
    const axis = axes.findIndex(key => Math.abs(direction[key]) > epsilon);
    applied.axis = axis;
    applied.turns += angle * direction.getComponent(axis) / halfPi;
    return rotateOnAxis.call(this, direction, angle);
  };
  controls.rotateLayer = function (angle, scramble, complete) {
    const move = game.scrambler.converted[0];
    converted.push(convertedTurn(size, move));
    const axis = axes.indexOf(move.axis);
    const rows = new Set(this.flipLayer.map(index =>
      Math.round(game.cube.pieces[index].position.getComponent(axis) * 6)));
    const row = rows.size === 1 ? rows.values().next().value : null;
    applied = { axis, row, turns: 0, count: this.flipLayer.length, rows: [...rows], name: move.name };
    actual.push(applied);
    const label = `scramble-quarter-${actual.length}:${move.name}`;
    rotateLayer.call(this, angle, scramble, layer => {
      if (game.scrambler.converted.length > 1) {
        compareDetector(game, label, report);
      }
      complete(layer);
    });
  };
  try {
    deal(game, difficulty, seed);
  } finally {
    delete controls.rotateLayer;
    delete controls.group.rotateOnAxis;
  }
  notationChecks(game, report);
  const { moves } = game.scrambler;
  let offset = 0;
  const wrong = { 'meaning-layer': [], 'meaning-angle': [] };
  moves.forEach((name, index) => {
    const expected = standardMove(size, name);
    const count = name[1] === '2' ? 2 : 1;
    const parts = actual.slice(offset, offset + count);
    offset += count;
    const label = `${index + 1}:${name}`;
    const layerCorrect = parts.length === count && parts.every(part =>
      part.axis === expected.axis && part.row === expected.row && part.count === size * size);
    const anglesOnGrid = parts.every(part => Math.abs(part.turns - Math.round(part.turns)) < epsilon);
    const netTurns = parts.reduce((sum, part) => sum + Math.round(part.turns), 0);
    const angleCorrect = parts.length === count && anglesOnGrid &&
      mod4(netTurns) === mod4(expected.turns);
    const details = `expected ${axes[expected.axis]} row=${expected.row} turns=${expected.turns}, got ` +
      parts.map(part => `${axes[part.axis]} rows=[${part.rows}] pieces=${part.count} turns=${part.turns}`).join(' + ');
    if (!layerCorrect) { wrong['meaning-layer'].push(`${label} ${details}`); logMeaning('meaning-layer', name); }
    if (!angleCorrect) { wrong['meaning-angle'].push(`${label} ${details}`); logMeaning('meaning-angle', name); }
    if (parts.length && mod4(netTurns) === 0) stats.idle++;
    if (parts.length && parts.every(part => part.axis === parts[0].axis && part.row === parts[0].row)) {
      if (parts[0].row !== null) stats.effective += Math.min(mod4(netTurns), mod4(-netTurns));
    } else {
      for (const part of parts) {
        if (part.count) stats.effective += Math.min(mod4(Math.round(part.turns)), mod4(-Math.round(part.turns)));
      }
    }
  });
  // One failure per scramble for each kind, naming the moves that went wrong.
  for (const [kind, list] of Object.entries(wrong)) {
    report(!list.length, kind, list.length ? list[0].split(' ')[0] : '-',
      `${list.length} of ${moves.length} moves; first: ${list[0] || ''}`);
  }
  report(offset === actual.length, 'conversion-count', 'deal',
    `expected ${offset} layer operations, got ${actual.length}`);

  stats.scrambles++;
  stats.nominal += game.scrambler.scrambleLength[size][difficulty];
  const actualStickers = readStickers(game);
  const poses = readPoses(game, (errors, name, position) =>
    report(errors.length === 0, 'illegal-pose', 'scramble-end',
      `piece ${name} at ${position}: ${[...new Set(errors)].join(', ')}`));
  const dealtHash = fingerprint(game, poses);
  const solvedKey = stateKey(solvedStickers(size));
  const forward = solvedStickers(size);
  for (const move of converted) turn(forward, move);
  report(stateKey(forward) === stateKey(actualStickers), 'forward-state', 'scramble-end',
    'game stickers differ from the independent application of the converted turns');
  const { independent, detector } = compareDetector(game, 'scramble-end', report);
  stats.modelSolved += Number(independent);
  stats.gameSolved += Number(detector);
  stats.oriented += Number(allCornersOriented(actualStickers, size));
  report(!independent, 'scramble-solved-stickers', 'scramble-end', 'the scramble left uniform sticker faces');
  report(!detector, 'scramble-solved-game', 'scramble-end', 'the game calls the scramble solved');

  let gameAccepted = detector;
  for (let index = converted.length - 1; index >= 0; index--) {
    const move = converted[index];
    turn(actualStickers, { ...move, turns: -move.turns });
    gameAccepted = playerTurn(game, move.axis, move.row, -move.turns);
    compareDetector(game, `inverse-quarter-${index + 1}:${actual[index].name}`, report, gameAccepted);
  }
  report(stateKey(actualStickers) === solvedKey, 'inverse-stickers', 'inverse-end',
    'the converted inverse did not restore the original sticker layout');
  report(stateKey(readStickers(game)) === solvedKey, 'inverse-game-state', 'inverse-end',
    'the game turn path did not restore the original sticker layout');
  report(gameAccepted, 'detector-rejects-inverse', 'inverse-end', 'game rejected the cube after the inverse');
  return dealtHash;
}

// Deals that always run, whatever --seeds says: [size, difficulty, seed, why].
const REGRESSION = [
  [2, 0, 1608, 'B F U2 L2 R2 U2 B2 leaves the 2x2 solved, turned as a whole'],
  [2, 2, 498, 'an 11-move 2x2 scramble that leaves it solved'],
  [2, 2, 511, 'an 11-move 2x2 scramble that leaves it solved'],
  [2, 2, 513, 'an 11-move 2x2 scramble that leaves it solved'],
];

function* cases(seeds) {
  for (const size of sizes) {
    const game = makeGame(size);
    for (const difficulty of difficulties) {
      const extra = REGRESSION.filter(([s, d, seed]) => s === size && d === difficulty && seed > seeds).map(([, , seed]) => seed);
      for (const seed of [...Array.from({ length: seeds }, (_, i) => i + 1), ...extra]) {
        reset(game);
        yield { game, size, difficulty, seed };
      }
    }
  }
}

function run(seeds, out) {
  let checks = 0;
  let scrambles = 0;
  const failures = [];
  const counts = new Map();
  const hashes = [];
  const stats = new Map();
  const meanings = new Map();

  function record(where, passed, kind, move, why) {
    checks++;
    if (passed) return;
    failures.push({ kind, ...where, move, why });
    const count = (counts.get(kind) || 0) + 1;
    counts.set(kind, count);
    if (count <= 20) {
      console.log(`FAIL ${kind} size=${where.size} difficulty=${where.difficulty} seed=${where.seed} move=${move} ${why}`);
    }
  }

  for (const { game, size, difficulty, seed } of cases(seeds)) {
    const where = { size, difficulty, seed };
    const key = `${size}/${difficulty}`;
    if (!stats.has(key)) {
      stats.set(key, { scrambles: 0, nominal: 0, idle: 0, effective: 0, oriented: 0, modelSolved: 0, gameSolved: 0 });
    }
    const report = (...args) => record(where, ...args);
    const logMeaning = (kind, name) => {
      const group = `${kind}/${size}`;
      if (!meanings.has(group)) meanings.set(group, new Map());
      const moves = meanings.get(group);
      if (!moves.has(name)) moves.set(name, { count: 0, difficulty, seed });
      moves.get(name).count++;
    };
    scrambles++;
    try {
      hashes.push({ where, hash: auditScramble(game, difficulty, seed, report, stats.get(key), logMeaning) });
    } catch (error) {
      report(false, 'scramble-error', 'deal-or-inverse', error.message);
      hashes.push({ where, hash: null });
    }
  }

  for (const size of sizes) {
    const report = (...args) => record({ size, difficulty: 'n/a', seed: 'n/a' }, ...args);
    detectorProbes(makeGame(size), report);
  }
  {
    const themes = new Themes({});
    const names = Object.keys(themes.defaults);
    for (const name of names) {
      const face = ['U', 'D', 'F', 'R', 'B', 'L'].map(key => themes.defaults[name][key]);
      record({ size: 'all', difficulty: 'n/a', seed: 'n/a' }, face.every(Number.isInteger) && new Set(face).size === 6,
        'theme-colors', name, `face colors ${face.map(c => '#' + Number(c).toString(16).padStart(6, '0')).join(' ')}`);
    }
    console.log(`INFO themes checked for six different face colors: ${names.join(', ')}`);
  }

  const child = spawnSync(process.execPath, [__filename, '--fingerprint-child', String(seeds)], {
    encoding: 'utf8', maxBuffer: Math.max(1024 * 1024, hashes.length * 80),
  });
  if (child.status !== 0) {
    record({ size: 'all', difficulty: 'all', seed: 'all' }, false, 'determinism-process', 'deal',
      child.error?.message || child.stderr.trim().split('\n').find(line => line.includes('Error')) ||
      `child status=${child.status}, signal=${child.signal}`);
  } else {
    const replay = child.stdout.trim().split('\n');
    for (const [index, { where, hash }] of hashes.entries()) {
      record(where, hash === replay[index], 'determinism-state', 'scramble-end',
        `parent hash=${hash}, second-process hash=${replay[index]}`);
    }
  }

  for (const [kind, count] of counts) {
    if (count > 20) console.log(`INFO ${kind} total=${count} (first 20 shown)`);
  }
  for (const [group, moves] of meanings) {
    const [kind, size] = group.split('/');
    const entries = [...moves].sort(([a], [b]) => a.localeCompare(b));
    console.log(`INFO ${kind} size=${size} counts by move (count@difficulty/seed): ` +
      entries.map(([name, { count, difficulty, seed }]) => `${name}=${count}@${difficulty}/${seed}`).join(' '));
  }
  for (const [key, totals] of stats) {
    const [size, difficulty] = key.split('/');
    console.log(`INFO size=${size} difficulty=${difficulty} scrambles=${totals.scrambles} nominal-moves=${totals.nominal} moves-that-turn-nothing=${totals.idle} effective-quarter-turns=${totals.effective} corners-oriented=${totals.oriented} sticker-solved=${totals.modelSolved} game-solved=${totals.gameSolved}`);
  }

  if (out) writeFileSync(out, JSON.stringify(failures, null, 2) + '\n');
  console.log(`SUMMARY scrambles=${scrambles} checks=${checks} failures=${failures.length}`);
  process.exitCode = failures.length ? 1 : 0;
}

function seedCount(value) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) {
    throw new Error('--seeds requires a positive integer');
  }
  return Number(value);
}

const args = process.argv.slice(2);
if (args[0] === '--fingerprint-child') {
  const hashes = [];
  for (const { game, difficulty, seed } of cases(seedCount(args[1]))) {
    deal(game, difficulty, seed);
    hashes.push(fingerprint(game, readPoses(game)));
  }
  console.log(hashes.join('\n'));
} else {
  let seeds = 10;
  let out;
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (flag === '--seeds') seeds = seedCount(value);
    else if (flag === '--out' && value && !value.startsWith('--')) out = value;
    else throw new Error('Usage: node tests/test-solvable.cjs [--seeds N] [--out failures.json]');
  }
  run(seeds, out);
}
