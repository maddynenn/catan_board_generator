// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, INVENTORY, MAX_GOLD, generate, layout, isRed, encode, decode } from './board.js';

const count = (items) => items.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {});

test('board shapes have the right hexes and coast', () => {
  for (const [size, hexes, edges] of [['standard', 19, 30], ['long', 24, 34]]) {
    const l = layout(SIZES[size].columns);
    assert.equal(l.cells.length, hexes);
    assert.equal(l.coast.length, edges);
    assert.equal(new Set(l.coast).size, edges);
  }
});

for (const size of Object.keys(SIZES)) {
  for (let gold = 0; gold <= MAX_GOLD; gold++) {
    test(`${size} board with ${gold} gold is buildable and follows the rules`, () => {
      for (let i = 0; i < 500; i++) {
        const spreadReds = i % 2 === 0;
        const spreadSame = i % 4 < 2;
        const { hexes, ports, neighbors } = generate({ size, gold, spreadReds, spreadSame, seed: `s${i}` });

        const terrain = count(hexes.map((h) => h.terrain));
        assert.equal(terrain.gold || 0, gold);
        assert.equal(terrain.desert, 1);
        for (const t in terrain) assert.ok(terrain[t] <= INVENTORY.terrain[t], t);

        const numbers = count(hexes.filter((h) => h.number).map((h) => h.number));
        assert.deepEqual(numbers, SIZES[size].tokens);
        for (const n in numbers) assert.ok(numbers[n] <= INVENTORY.tokens[n], n);

        hexes.forEach((h, a) => {
          assert.equal(h.number === null, h.terrain === 'desert');
          for (const b of neighbors[a]) {
            const m = hexes[b].number;
            if (spreadReds) assert.ok(!(isRed(h.number) && isRed(m)));
            if (spreadSame && h.number) assert.notEqual(h.number, m);
          }
        });

        assert.deepEqual(count(ports.map((p) => p.type)),
          { any: 4, forest: 1, pasture: 1, fields: 1, hills: 1, mountains: 1 });
        // No two ports share a corner.
        const corners = ports.flatMap((p) => [p.a, p.b]).map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`);
        assert.equal(new Set(corners).size, 18);
      }
    });
  }
}

test('share links reproduce the same board', () => {
  const options = { size: 'long', gold: 2, spreadReds: true, spreadSame: false, seed: 'abc123' };
  assert.deepEqual(decode(encode(options)), options);
  assert.deepEqual(generate(options), generate(decode(encode(options))));
  for (const bad of ['', 'huge.0.11.abc', 'long.3.11.abc', 'long.1.11.<b>']) assert.equal(decode(bad), null);
});
