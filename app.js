import { generate, encode, decode, isRed } from './board.js';

const TERRAIN = {
  forest: { name: 'Forest', icon: '🌲', color: '#2f7d43' },
  pasture: { name: 'Pasture', icon: '🐑', color: '#a3d468' },
  fields: { name: 'Fields', icon: '🌾', color: '#f2c744' },
  hills: { name: 'Hills', icon: '🧱', color: '#c9643a' },
  mountains: { name: 'Mountains', icon: '⛰️', color: '#8f98a6' },
  gold: { name: 'Gold', icon: '💰', color: '#ffe9a0' },
  desert: { name: 'Desert', icon: '🌵', color: '#dcc596' },
};
const STORAGE_KEY = 'catan-board';
const S = 50; // hex side length in SVG units

const $ = (id) => document.getElementById(id);
const form = $('options');
let options;

const pips = (n) => 6 - Math.abs(7 - n);

function hexSvg({ x, y, terrain, number }) {
  const cx = x * S;
  const cy = y * S;
  const points = [0, 1, 2, 3, 4, 5]
    .map((k) => `${cx + S * Math.cos((k * Math.PI) / 3)},${cy + S * Math.sin((k * Math.PI) / 3)}`)
    .join(' ');
  const t = TERRAIN[terrain];
  let svg = `<polygon class="hex" points="${points}" fill="${t.color}"/>`;
  if (number === null) return `${svg}<text class="icon big" x="${cx}" y="${cy}">${t.icon}</text>`;
  svg += `<text class="icon" x="${cx}" y="${cy - 24}">${t.icon}</text>`;
  svg += `<g class="token${isRed(number) ? ' red' : ''}"><circle cx="${cx}" cy="${cy + 11}" r="20"/>`;
  svg += `<text x="${cx}" y="${cy + 8}">${number}</text>`;
  for (let i = 0; i < pips(number); i++) {
    svg += `<circle class="pip" cx="${cx + (i - (pips(number) - 1) / 2) * 5}" cy="${cy + 23}" r="1.7"/>`;
  }
  return `${svg}</g>`;
}

function portSvg({ a, b, angle, type }) {
  const px = ((a.x + b.x) / 2 + 0.52 * Math.cos(angle)) * S;
  const py = ((a.y + b.y) / 2 + 0.52 * Math.sin(angle)) * S;
  const piers = [a, b]
    .map((c) => `<line class="pier" x1="${px}" y1="${py}" x2="${c.x * S}" y2="${c.y * S}"/>`)
    .join('');
  const label = type === 'any'
    ? `<text class="ratio" x="${px}" y="${py}">3:1</text>`
    : `<text class="port-icon" x="${px}" y="${py - 5}">${TERRAIN[type].icon}</text>
       <text class="ratio small" x="${px}" y="${py + 10}">2:1</text>`;
  return `${piers}<circle class="port" cx="${px}" cy="${py}" r="18"/>${label}`;
}

function render() {
  const { hexes, ports } = generate(options);
  const w = (Math.max(...hexes.map((h) => h.x)) + 1.95) * S;
  const h = (Math.max(...hexes.map((c) => c.y)) + 1.8) * S;
  $('board').setAttribute('viewBox', `${-w} ${-h} ${2 * w} ${2 * h}`);
  $('board').innerHTML = ports.map(portSvg).join('') + hexes.map(hexSvg).join('');

  $('tiles').innerHTML = Object.entries(TERRAIN)
    .map(([id, t]) => [t, hexes.filter((x) => x.terrain === id).length])
    .filter(([, n]) => n)
    .map(([t, n]) => `<li><span style="background:${t.color}">${t.icon}</span>${n} ${t.name}</li>`)
    .join('');

  form.elements.size.value = options.size;
  form.elements.gold.value = options.gold;
  form.elements.spreadReds.checked = options.spreadReds;
  form.elements.spreadSame.checked = options.spreadSame;
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, encode(options)); } catch { /* private browsing */ }
}

function load() {
  try { return decode(localStorage.getItem(STORAGE_KEY) || ''); } catch { return null; }
}

function newBoard() {
  options = {
    size: form.elements.size.value,
    gold: Number(form.elements.gold.value),
    spreadReds: form.elements.spreadReds.checked,
    spreadSame: form.elements.spreadSame.checked,
    seed: Math.random().toString(36).slice(2, 8) || '0',
  };
  history.pushState(null, '', `#${encode(options)}`);
  save();
  render();
}

async function share() {
  const url = location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Catan board', url });
    } else {
      await navigator.clipboard.writeText(url);
      $('share').textContent = 'Link copied!';
      setTimeout(() => { $('share').textContent = 'Share'; }, 1500);
    }
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this link:', url);
  }
}

$('generate').addEventListener('click', newBoard);
$('share').addEventListener('click', share);
form.addEventListener('change', newBoard);
// Back button, or a share link pasted into an open tab.
window.addEventListener('popstate', () => {
  const linked = decode(location.hash.slice(1));
  if (linked) { options = linked; save(); render(); }
});

// A share link wins; otherwise reopen the last board so a reload mid-setup is safe.
options = decode(location.hash.slice(1)) || load();
if (options) {
  history.replaceState(null, '', `#${encode(options)}`);
  save();
  render();
} else {
  newBoard();
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
