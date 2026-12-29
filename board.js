// Board rules and generation. No DOM code here, so it can be tested in Node.

const SQRT3 = Math.sqrt(3);

// Everything in the box: base game + Seafarers.
export const INVENTORY = {
  terrain: { forest: 5, pasture: 5, fields: 5, hills: 5, mountains: 5, desert: 3, gold: 2 },
  tokens: { 2: 2, 3: 3, 4: 3, 5: 3, 6: 3, 8: 3, 9: 3, 10: 3, 11: 3, 12: 2 },
};
export const MAX_GOLD = INVENTORY.terrain.gold;

// `columns` is hexes per column. `ports` are positions along the coast, counted
// clockwise from the lower-left hex. The base frame spaces ports 3, 3, 4 edges
// apart; each single Seafarers insert adds 2 port-free edges to a long side.
export const SIZES = {
  standard: {
    columns: [3, 4, 5, 4, 3],
    terrain: { forest: 4, pasture: 4, fields: 4, hills: 3, mountains: 3, desert: 1 },
    tokens: { 2: 1, 3: 2, 4: 2, 5: 2, 6: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 1 },
    ports: [0, 3, 6, 10, 13, 16, 20, 23, 26],
  },
  long: {
    columns: [4, 5, 6, 5, 4],
    terrain: { forest: 5, pasture: 5, fields: 5, hills: 4, mountains: 4, desert: 1 },
    // The mix the Seafarers rulebook uses for its 23-number setup.
    tokens: { 2: 1, 3: 2, 4: 3, 5: 3, 6: 2, 8: 2, 9: 3, 10: 3, 11: 3, 12: 1 },
    ports: [2, 5, 8, 12, 15, 20, 24, 27, 30],
  },
};

const PORT_TYPES = ['any', 'any', 'any', 'any', 'forest', 'pasture', 'fields', 'hills', 'mountains'];
const RESOURCES = ['forest', 'pasture', 'fields', 'hills', 'mountains'];

export const isRed = (n) => n === 6 || n === 8;

// Turns a seed string into a repeatable random number generator.
function makeRandom(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const expand = (counts) => Object.entries(counts).flatMap(([k, n]) => Array(n).fill(k));

const key = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`;

// Hex centers (hex side length = 1), neighbors, and coast edges in clockwise order.
export function layout(columns) {
  const cells = columns.flatMap((height, c) =>
    Array.from({ length: height }, (_, i) => ({
      x: 1.5 * (c - (columns.length - 1) / 2),
      y: SQRT3 * (i - (height - 1) / 2),
    })));
  const lookup = new Map(cells.map((cell, i) => [key(cell.x, cell.y), i]));

  const corner = (cell, k) => ({
    x: cell.x + Math.cos((k * Math.PI) / 3),
    y: cell.y + Math.sin((k * Math.PI) / 3),
  });

  const neighbors = cells.map(() => []);
  const coastByStart = new Map();
  cells.forEach((cell, i) => {
    for (let k = 0; k < 6; k++) {
      const angle = ((k + 0.5) * Math.PI) / 3;
      const n = lookup.get(key(cell.x + SQRT3 * Math.cos(angle), cell.y + SQRT3 * Math.sin(angle)));
      if (n !== undefined) {
        neighbors[i].push(n);
      } else {
        const a = corner(cell, k);
        coastByStart.set(key(a.x, a.y), { cell: i, a, b: corner(cell, k + 1), angle });
      }
    }
  });

  // Walk the coast, starting at the lower-left hex's lower-left edge.
  const first = corner(cells[columns[0] - 1], 2);
  const coast = [];
  let edge = coastByStart.get(key(first.x, first.y));
  while (coast.length < coastByStart.size) {
    coast.push(edge);
    edge = coastByStart.get(key(edge.b.x, edge.b.y));
  }
  return { cells, neighbors, coast };
}

function pickTerrain(size, gold, random) {
  const counts = { ...size.terrain, gold };
  // Each gold hex replaces one of whichever resource is most common.
  for (let i = 0; i < gold; i++) {
    const most = Math.max(...RESOURCES.map((r) => counts[r]));
    const choices = RESOURCES.filter((r) => counts[r] === most);
    counts[choices[Math.floor(random() * choices.length)]]--;
  }
  return shuffle(expand(counts), random);
}

function placeNumbers(terrain, neighbors, size, { spreadReds, spreadSame }, random) {
  const spots = terrain.flatMap((t, i) => (t === 'desert' ? [] : [i]));
  // Reds first, since they are the hardest to fit.
  const tokens = shuffle(expand(size.tokens).map(Number), random)
    .sort((a, b) => isRed(b) - isRed(a));

  for (let attempt = 0; attempt < 5000; attempt++) {
    const numbers = Array(terrain.length).fill(null);
    const placedAll = tokens.every((token) => {
      const open = spots.filter((i) => numbers[i] === null && neighbors[i].every((n) =>
        !(spreadReds && isRed(token) && isRed(numbers[n])) &&
        !(spreadSame && numbers[n] === token)));
      if (!open.length) return false;
      numbers[open[Math.floor(random() * open.length)]] = token;
      return true;
    });
    if (placedAll) return numbers;
  }
  throw new Error('Could not place the numbers');
}

// The same options and seed always give the same board.
export function generate({ size, gold, spreadReds, spreadSame, seed }) {
  const spec = SIZES[size];
  const random = makeRandom(seed);
  const { cells, neighbors, coast } = layout(spec.columns);
  const terrain = pickTerrain(spec, gold, random);
  const numbers = placeNumbers(terrain, neighbors, spec, { spreadReds, spreadSame }, random);
  const portTypes = shuffle(PORT_TYPES, random);
  return {
    hexes: cells.map((c, i) => ({ ...c, terrain: terrain[i], number: numbers[i] })),
    ports: spec.ports.map((p, i) => ({ ...coast[p], type: portTypes[i] })),
    neighbors,
  };
}

// Share-link format, for example "long.1.11.k3x9ab".
export const encode = (o) =>
  `${o.size}.${o.gold}.${+o.spreadReds}${+o.spreadSame}.${o.seed}`;

export function decode(text) {
  const m = /^(standard|long)\.(\d)\.([01])([01])\.([a-z0-9]{1,20})$/.exec(text);
  if (!m || +m[2] > MAX_GOLD) return null;
  return { size: m[1], gold: +m[2], spreadReds: m[3] === '1', spreadSame: m[4] === '1', seed: m[5] };
}
