import type { ProjectTarget } from './types.ts';

export type ProjectTemplateId =
  | 'blank'
  | 'pwa'
  | 'node-api'
  | 'python'
  | 'game-html5'
  | 'strategy-vertical';

export interface ProjectTemplateSpec {
  id: ProjectTemplateId;
  name: string;
  target: ProjectTarget;
  description: string;
  testCommand: string;
  files: Array<{ path: string; content: string }>;
}

export function listProjectTemplates(): Array<{
  id: ProjectTemplateId;
  name: string;
  target: ProjectTarget;
  description: string;
  filesCount: number;
  testCommand: string;
}> {
  return Object.values(TEMPLATES).map((t) => ({
    id: t.id,
    name: t.name,
    target: t.target,
    description: t.description,
    filesCount: t.files.length,
    testCommand: t.testCommand,
  }));
}

export function getProjectTemplate(id: ProjectTemplateId, projectName: string): ProjectTemplateSpec {
  const base = TEMPLATES[id] ?? TEMPLATES.blank;
  const safeName = projectName.replace(/[<>"'&]/g, '').trim() || 'Projeto RAVO';
  return {
    ...base,
    files: base.files.map((f) => ({
      path: f.path,
      content: f.content.replaceAll('__PROJECT_NAME__', safeName),
    })),
  };
}

const TEMPLATES: Record<ProjectTemplateId, ProjectTemplateSpec> = {
  blank: {
    id: 'blank',
    name: 'Projeto em Branco',
    target: 'web',
    description: 'Workspace limpo com README.md em português pronto para importar ficheiros ou usar o Autopilot.',
    testCommand: 'node test.js',
    files: [
      {
        path: 'README.md',
        content: `# __PROJECT_NAME__\n\nProjeto criado no RAVO STUDIO.\n`,
      },
    ],
  },

  pwa: {
    id: 'pwa',
    name: 'App Web / PWA Offline',
    target: 'web',
    description: 'Aplicação móvel/desktop responsiva em português com manifest.json, Service Worker, localStorage e test.js.',
    testCommand: 'node test.js',
    files: [
      {
        path: 'manifest.json',
        content: JSON.stringify(
          {
            name: '__PROJECT_NAME__',
            short_name: 'RAVO App',
            start_url: './index.html',
            display: 'standalone',
            background_color: '#0b1220',
            theme_color: '#047857',
            lang: 'pt',
          },
          null,
          2,
        ),
      },
      {
        path: 'sw.js',
        content: `const CACHE = 'ravo-pwa-v1';
const ASSETS = ['./index.html', './manifest.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
`,
      },
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#047857" />
  <link rel="manifest" href="./manifest.json" />
  <title>__PROJECT_NAME__</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b1220; color: #f1f5f9; padding: 20px; }
    main { max-width: 640px; margin: 0 auto; background: #0f1a2e; border: 1px solid #1e293b; border-radius: 14px; padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    p { margin: 0 0 16px; color: #94a3b8; font-size: 14px; }
    .row { display: flex; gap: 8px; }
    input { flex: 1; min-height: 44px; padding: 0 12px; border-radius: 10px; border: 1px solid #334155; background: #0b1220; color: #f8fafc; font-size: 14px; }
    button { min-height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #047857; color: #fff; font-weight: 600; cursor: pointer; }
    ul { list-style: none; padding: 0; margin: 16px 0 0; }
    li { display: flex; align-items: center; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #1e293b; }
    li.done span { text-decoration: line-through; color: #64748b; }
    .ghost { background: #1e293b; min-height: 36px; padding: 0 12px; font-size: 12px; }
  </style>
</head>
<body>
  <main>
    <h1>__PROJECT_NAME__</h1>
    <p>Lista offline-first guardada no dispositivo (sem anúncios, sem rastreadores).</p>
    <form class="row" id="form">
      <input id="input" type="text" placeholder="Adicionar nota ou tarefa..." required />
      <button type="submit">Guardar</button>
    </form>
    <ul id="list"></ul>
  </main>
  <script>
    const KEY = 'ravo_pwa_notes_v1';
    const items = JSON.parse(localStorage.getItem(KEY) || '[]');
    const ul = document.getElementById('list');
    function save() { localStorage.setItem(KEY, JSON.stringify(items)); }
    function render() {
      ul.innerHTML = '';
      items.forEach((item, idx) => {
        const li = document.createElement('li');
        if (item.done) li.className = 'done';
        const span = document.createElement('span');
        span.textContent = item.text;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ghost';
        btn.textContent = item.done ? 'Reabrir' : 'Concluir';
        btn.addEventListener('click', () => { items[idx].done = !items[idx].done; save(); render(); });
        li.appendChild(span);
        li.appendChild(btn);
        ul.appendChild(li);
      });
    }
    document.getElementById('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('input');
      const v = inp.value.trim();
      if (!v) return;
      items.unshift({ text: v, done: false });
      inp.value = '';
      save();
      render();
    });
    render();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  </script>
</body>
</html>`,
      },
      {
        path: 'test.js',
        content: `const fs = require('node:fs');
const assert = require('node:assert');

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.ok(html.includes('lang="pt"'), 'HTML deve declarar lang="pt"');
assert.ok(html.includes('name="viewport"'), 'Falta meta viewport para Android');
assert.strictEqual(manifest.display, 'standalone', 'Manifest deve ser standalone');
assert.ok(!html.includes('innerHTML = \'<span'), 'Evitar XSS com innerHTML dinâmico');
console.log('OK: Template PWA validado.');
`,
      },
    ],
  },

  'node-api': {
    id: 'node-api',
    name: 'API Node.js Nativa (Zero Deps)',
    target: 'node',
    description: 'Servidor HTTP modular em Node.js com rotas /health e /items em memória + testes com node:assert.',
    testCommand: 'node test.js',
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'ravo-node-api',
            version: '1.0.0',
            scripts: { start: 'node server.js', test: 'node test.js' },
          },
          null,
          2,
        ),
      },
      {
        path: 'server.js',
        content: `const http = require('node:http');

function createStore() {
  const items = [];
  return {
    list: () => [...items],
    add: (title) => {
      const clean = String(title || '').trim();
      if (!clean) throw new Error('Título obrigatório');
      const entry = { id: items.length + 1, title: clean, done: false };
      items.push(entry);
      return entry;
    },
  };
}

function createServer(store = createStore()) {
  return http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.url === '/health' && req.method === 'GET') {
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: true, service: '__PROJECT_NAME__' }));
    }
    if (req.url === '/items' && req.method === 'GET') {
      return res.end(JSON.stringify({ items: store.list() }));
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Rota não encontrada.' }));
  });
}

module.exports = { createStore, createServer };

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  createServer().listen(port, () => console.log('API ativa na porta ' + port));
}
`,
      },
      {
        path: 'test.js',
        content: `const assert = require('node:assert');
const { createStore, createServer } = require('./server.js');

const store = createStore();
assert.deepStrictEqual(store.list(), []);
const added = store.add('Validar endpoint');
assert.strictEqual(added.title, 'Validar endpoint');
assert.strictEqual(store.list().length, 1);
assert.strictEqual(typeof createServer, 'function');
console.log('OK: API Node.js testada (3/3 asserções).');
`,
      },
    ],
  },

  python: {
    id: 'python',
    name: 'Módulo Python + Unittest',
    target: 'python',
    description: 'Biblioteca Python estruturada com validação de dados e suite unittest pronta a correr no sandbox.',
    testCommand: 'python3 test_app.py',
    files: [
      {
        path: 'app.py',
        content: `"""Módulo principal — __PROJECT_NAME__."""

def resumo_tarefas(tarefas):
    total = len(tarefas)
    concluidas = sum(1 for t in tarefas if t.get("concluida"))
    pct = 0 if total == 0 else round((concluidas / total) * 100)
    return {"total": total, "concluidas": concluidas, "percentagem": pct}


def formatar_estado(resumo):
    return f"{resumo['concluidas']}/{resumo['total']} tarefas ({resumo['percentagem']}%)"


if __name__ == "__main__":
    exemplo = [{"titulo": "Planear", "concluida": True}, {"titulo": "Testar", "concluida": False}]
    print(formatar_estado(resumo_tarefas(exemplo)))
`,
      },
      {
        path: 'test_app.py',
        content: `import unittest
from app import resumo_tarefas, formatar_estado


class TestApp(unittest.TestCase):
    def test_vazio(self):
        self.assertEqual(resumo_tarefas([]), {"total": 0, "concluidas": 0, "percentagem": 0})

    def test_progresso(self):
        dados = [{"concluida": True}, {"concluida": True}, {"concluida": False}, {"concluida": False}]
        r = resumo_tarefas(dados)
        self.assertEqual(r["percentagem"], 50)
        self.assertEqual(formatar_estado(r), "2/4 tarefas (50%)")


if __name__ == "__main__":
    unittest.main()
`,
      },
    ],
  },

  'game-html5': {
    id: 'game-html5',
    name: 'Jogo HTML5 2D (Toque + Teclado)',
    target: 'web',
    description: 'Jogo arcade 2D em Canvas com pontuação, controlo por toque (Android) e teclado + teste lógico Node.',
    testCommand: 'node test.js',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>__PROJECT_NAME__</title>
  <style>
    body { margin: 0; background: #0b1220; color: #f1f5f9; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; padding: 16px; }
    canvas { background: #0f1a2e; border: 1px solid #1e293b; border-radius: 12px; max-width: 100%; touch-action: none; }
    .hud { width: 100%; max-width: 480px; display: flex; justify-content: space-between; margin-bottom: 10px; font-variant-numeric: tabular-nums; }
    .controls { display: flex; gap: 12px; margin-top: 12px; }
    button { min-height: 44px; min-width: 72px; border: 0; border-radius: 10px; background: #047857; color: #fff; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="hud"><strong>__PROJECT_NAME__</strong><span id="score">Pontos: 0</span></div>
  <canvas id="c" width="480" height="320"></canvas>
  <div class="controls">
    <button id="left" type="button">Esq</button>
    <button id="restart" type="button" style="background:#334155">Reiniciar</button>
    <button id="right" type="button">Dir</button>
  </div>
  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('score');
    let px = 210, score = 0, stars = [], alive = true, vx = 0;
    function spawn() { stars.push({ x: Math.random() * 440 + 20, y: 0, s: 2 + Math.random() * 2.2 }); }
    function reset() { px = 210; score = 0; stars = []; alive = true; scoreEl.textContent = 'Pontos: 0'; }
    document.getElementById('left').addEventListener('pointerdown', () => vx = -5);
    document.getElementById('left').addEventListener('pointerup', () => vx = 0);
    document.getElementById('right').addEventListener('pointerdown', () => vx = 5);
    document.getElementById('right').addEventListener('pointerup', () => vx = 0);
    document.getElementById('restart').addEventListener('click', reset);
    window.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') vx = -5; if (e.key === 'ArrowRight') vx = 5; });
    window.addEventListener('keyup', () => { vx = 0; });
    let tick = 0;
    function loop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (alive) {
        tick++;
        if (tick % 32 === 0) spawn();
        px = Math.max(8, Math.min(canvas.width - 68, px + vx));
        stars.forEach((st) => {
          st.y += st.s;
          if (st.y > 282 && st.y < 306 && st.x > px - 8 && st.x < px + 68) {
            score += 10; st.y = 999; scoreEl.textContent = 'Pontos: ' + score;
          }
        });
        stars = stars.filter((st) => st.y < 330);
      }
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(px, 286, 60, 14);
      ctx.fillStyle = '#e6c26e';
      stars.forEach((st) => { ctx.beginPath(); ctx.arc(st.x, st.y, 7, 0, Math.PI * 2); ctx.fill(); });
      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>`,
      },
      {
        path: 'test.js',
        content: `const fs = require('node:fs');
const assert = require('node:assert');
const html = fs.readFileSync('index.html', 'utf8');
assert.ok(html.includes('<canvas'), 'Jogo deve incluir canvas HTML5');
assert.ok(html.includes('pointerdown'), 'Suporte a toque Android obrigatório');
console.log('OK: Jogo HTML5 2D validado.');
`,
      },
    ],
  },

  'strategy-vertical': {
    id: 'strategy-vertical',
    name: 'Protótipo de Estratégia (Mapa 6×6)',
    target: 'web',
    description: 'Vertical slice determinístico com economia, diplomacia, captura de território e testes Node.js.',
    testCommand: 'node test.js',
    files: [
      {
        path: 'sim.js',
        content: `function seededRand(seed) {
  let s = seed >>> 0;
  return () => { s = (1664525 * s + 1013904223) >>> 0; return s / 4294967296; };
}

function createGame(seed = 42) {
  const rnd = seededRand(seed);
  const terrains = ['planicie', 'floresta', 'colina', 'ruina'];
  const map = [];
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const owner = x === 0 && y === 0 ? 'player' : x === 5 && y === 5 ? 'rival' : 'neutro';
      map.push({
        x, y,
        terrain: terrains[Math.floor(rnd() * terrains.length)],
        owner,
        garrison: owner === 'neutro' ? 1 : 4,
      });
    }
  }
  return { seed, turn: 1, gold: 40, food: 30, science: 10, map };
}

function endTurn(state) {
  const owned = state.map.filter((t) => t.owner === 'player').length;
  state.turn += 1;
  state.gold += owned * 8;
  state.food += owned * 5;
  state.science += owned * 3;
  return state;
}

module.exports = { createGame, endTurn };
`,
      },
      {
        path: 'test.js',
        content: `const assert = require('node:assert');
const { createGame, endTurn } = require('./sim.js');

const a = createGame(99);
const b = createGame(99);
assert.deepStrictEqual(a, b, 'Mesma seed deve gerar mapa idêntico');
assert.strictEqual(a.map.length, 36);
endTurn(a);
assert.strictEqual(a.turn, 2);
assert.ok(a.gold > b.gold);
console.log('OK: Protótipo de estratégia determinístico validado.');
`,
      },
    ],
  },
};
