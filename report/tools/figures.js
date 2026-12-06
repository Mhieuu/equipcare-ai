// Render toan bo do thi minh hoa tu file HTML trong report/figures/src.
const fs = require('fs');
const path = require('path');
const { shot } = require('./shot');

const SRC = path.join(__dirname, '..', 'figures', 'src');

// Kich thuoc viewport cho tung hinh
const WIDTH = {
  'fig-arch': 1200,
  'fig-usecase': 1150,
  'fig-fsm': 1150,
  'fig-erd': 1350,
  'fig-perf': 1150,
  'fig-deploy': 1150,
};

for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.html'))) {
  const name = path.basename(f, '.html');
  const html = fs.readFileSync(path.join(SRC, f), 'utf8');
  shot(name, html, WIDTH[name] || 1200);
}
console.log('Hoan tat render ' + Object.keys(WIDTH).length + ' hinh.');
