// Core rules, recreated from the original Famous.ai bundle.
export const SIZE = 12;
export const COLS = 'ABCDEFGHIJKL'.split('');
export const FLEET = [
  { id: 'carrier', name: 'Carrier', size: 5 },
  { id: 'battleship', name: 'Battleship', size: 4 },
  { id: 'cruiser', name: 'Cruiser', size: 3 },
  { id: 'submarine', name: 'Submarine', size: 3 },
  { id: 'minesweeper', name: 'Minesweeper', size: 3 },
  { id: 'destroyer', name: 'Destroyer', size: 2 },
];

export const label = (r, c) => `${COLS[c]}${r + 1}`;

export function emptyGrid() {
  return Array.from({ length: SIZE }, (_, row) =>
    Array.from({ length: SIZE }, (_, col) => ({ row, col, shipId: null, isHit: false, isMiss: false })));
}
export function newPlayer(name) { return { name, grid: emptyGrid(), ships: [] }; }

// Fixed: readiness is based on the fleet size, never a hard-coded number.
export const allShipsPlaced = (p) => p.ships.length === FLEET.length;

export function shipCells(r, c, size, horiz) {
  return Array.from({ length: size }, (_, i) => (horiz ? [r, c + i] : [r + i, c]));
}
export function canPlace(grid, r, c, size, horiz) {
  return shipCells(r, c, size, horiz).every(([y, x]) =>
    y >= 0 && x >= 0 && y < SIZE && x < SIZE && !grid[y][x].shipId);
}
export function placeShip(player, def, r, c, horiz) {
  if (!canPlace(player.grid, r, c, def.size, horiz)) return null;
  const grid = player.grid.map((row) => row.map((cell) => ({ ...cell })));
  const positions = shipCells(r, c, def.size, horiz);
  positions.forEach(([y, x]) => { grid[y][x].shipId = def.id; });
  return { ...player, grid, ships: [...player.ships, { ...def, positions, horiz, hits: 0 }] };
}
export function removeShip(player, shipId) {
  const grid = player.grid.map((row) => row.map((cell) => (cell.shipId === shipId ? { ...cell, shipId: null } : { ...cell })));
  return { ...player, grid, ships: player.ships.filter((s) => s.id !== shipId) };
}
export function randomFleet(name) {
  for (;;) {
    let p = newPlayer(name), ok = true;
    for (const def of FLEET) {
      let placed = null;
      for (let t = 0; t < 100 && !placed; t++) {
        placed = placeShip(p, def, rnd(SIZE), rnd(SIZE), Math.random() < 0.5);
      }
      if (!placed) { ok = false; break; }
      p = placed;
    }
    if (ok) return p;
  }
}
const rnd = (n) => Math.floor(Math.random() * n);

// Fire at a defender. Returns { player, result: 'hit'|'miss'|'sunk'|'repeat', ship }.
export function fire(defender, r, c) {
  const cell = defender.grid[r][c];
  if (cell.isHit || cell.isMiss) return { player: defender, result: 'repeat' };
  const grid = defender.grid.map((row) => row.map((x) => ({ ...x })));
  if (!cell.shipId) {
    grid[r][c].isMiss = true;
    return { player: { ...defender, grid }, result: 'miss' };
  }
  grid[r][c].isHit = true;
  let sunkShip = null;
  const ships = defender.ships.map((s) => {
    if (s.id !== cell.shipId) return s;
    const n = { ...s, hits: s.hits + 1 };
    if (n.hits === n.size) sunkShip = n;
    return n;
  });
  return { player: { ...defender, grid, ships }, result: sunkShip ? 'sunk' : 'hit', ship: sunkShip };
}
export const fleetSunk = (p) => p.ships.every((s) => s.hits === s.size);

// ---------- AI ----------
// Easy: random. Medium: hunt/target with line-locking. Hard: medium + checkerboard hunting.
export function aiMove(grid, difficulty, ai) {
  const open = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE && !grid[r][c].isHit && !grid[r][c].isMiss;
  if (difficulty !== 'easy') {
    // Unsunk hits = hits on cells whose ship isn't fully sunk (AI tracks these itself).
    const hits = ai.targets;
    if (hits.length) {
      let cands = [];
      if (hits.length >= 2) {
        const horiz = hits.every(([r]) => r === hits[0][0]);
        const vert = hits.every(([, c]) => c === hits[0][1]);
        if (horiz || vert) {
          const sorted = [...hits].sort((a, b) => (horiz ? a[1] - b[1] : a[0] - b[0]));
          const [f, l] = [sorted[0], sorted[sorted.length - 1]];
          cands = horiz ? [[f[0], f[1] - 1], [l[0], l[1] + 1]] : [[f[0] - 1, f[1]], [l[0] + 1, l[1]]];
          cands = cands.filter(([r, c]) => open(r, c));
        }
      }
      if (!cands.length) {
        for (const [r, c] of hits) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (open(r + dr, c + dc)) cands.push([r + dr, c + dc]);
      }
      if (cands.length) return cands[rnd(cands.length)];
    }
  }
  let all = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (open(r, c)) all.push([r, c]);
  if (difficulty === 'hard') {
    const chk = all.filter(([r, c]) => (r + c) % 2 === 0);
    if (chk.length) all = chk;
  }
  return all[rnd(all.length)];
}
