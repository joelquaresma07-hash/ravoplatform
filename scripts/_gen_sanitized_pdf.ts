import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { redactSecrets } from '../server/memoryPdf.ts';

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, 'public', 'assets', 'ravo-studio-completo-sanitizado.pdf');
const LETTER_PATH = path.join(ROOT, 'public', 'assets', 'ravo-carta-continuidade.md');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  'build',
  'coverage',
  '.vite',
]);

const ALLOWED_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.html']);
const ROOT_FILES = ['package.json', 'metadata.json', 'tsconfig.json', 'vite.config.ts'];

function safePdfText(input: string): string {
  return redactSecrets(String(input ?? ''))
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, ' ');
}

function isExcludedPath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/');
  const parts = norm.split('/');
  if (parts.some((p) => EXCLUDED_DIRS.has(p))) return true;
  if (norm.startsWith('.env') || parts.some((p) => p.startsWith('.env'))) return true;
  if (norm.startsWith('public/assets/aistudio/')) return true;
  if (norm === 'public/assets/ravo-studio-completo-sanitizado.pdf') return true;
  if (norm === 'scripts/_gen_sanitized_pdf.ts') return true;
  if (norm.endsWith('-lock.json') || norm.endsWith('.lock')) return true;
  return false;
}

function collectFiles(dirRel: string, out: string[]): void {
  const absDir = path.join(ROOT, dirRel);
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = dirRel ? `${dirRel}/${entry.name}` : entry.name;
    if (isExcludedPath(rel)) continue;
    if (entry.isDirectory()) {
      collectFiles(rel, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_EXTENSIONS.has(ext)) {
        out.push(rel.replace(/\\/g, '/'));
      }
    }
  }
}

function gatherSourceInventory(): string[] {
  const files: string[] = [];
  for (const f of ROOT_FILES) {
    if (fs.existsSync(path.join(ROOT, f)) && !isExcludedPath(f)) {
      files.push(f);
    }
  }
  if (fs.existsSync(path.join(ROOT, 'index.html'))) {
    files.push('index.html');
  }
  if (fs.existsSync(path.join(ROOT, 'server.ts'))) {
    files.push('server.ts');
  }
  collectFiles('server', files);
  collectFiles('src', files);
  return Array.from(new Set(files)).sort((a, b) => a.localeCompare(b));
}

function addSectionHeader(doc: PDFKit.PDFDocument, number: string, title: string): void {
  doc.addPage();
  doc.fillColor('#0B1220').rect(0, 0, doc.page.width, 64).fill();
  doc.fillColor('#42D9D0').font('Helvetica-Bold').fontSize(10).text(`SECÇÃO ${number}`, 44, 18);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text(safePdfText(title), 44, 32);
  doc.moveDown(2.2);
  doc.fillColor('#111827').font('Helvetica').fontSize(9.5);
  doc.y = 84;
}

function addSubHeading(doc: PDFKit.PDFDocument, text: string): void {
  if (doc.y > doc.page.height - 90) doc.addPage();
  doc.moveDown(0.6);
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text(safePdfText(text));
  doc.moveDown(0.25);
  doc.fillColor('#1F2937').font('Helvetica').fontSize(9.2);
}

function addBody(doc: PDFKit.PDFDocument, text: string): void {
  doc.fillColor('#1F2937').font('Helvetica').fontSize(9.2).text(safePdfText(text), {
    lineGap: 2.5,
  });
}

function addBullet(doc: PDFKit.PDFDocument, text: string): void {
  doc.fillColor('#1F2937').font('Helvetica').fontSize(9.2).text(`• ${safePdfText(text)}`, {
    indent: 10,
    lineGap: 2,
  });
}

function addTableRow(
  doc: PDFKit.PDFDocument,
  col1: string,
  col2: string,
  col3: string,
  isHeader = false
): void {
  if (doc.y > doc.page.height - 70) {
    doc.addPage();
    doc.y = 48;
  }
  const y = doc.y;
  const x1 = 44;
  const w1 = 155;
  const x2 = x1 + w1 + 8;
  const w2 = 125;
  const x3 = x2 + w2 + 8;
  const w3 = doc.page.width - 44 - x3;

  doc.font(isHeader ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.2);
  const h1 = doc.heightOfString(safePdfText(col1), { width: w1 });
  const h2 = doc.heightOfString(safePdfText(col2), { width: w2 });
  const h3 = doc.heightOfString(safePdfText(col3), { width: w3 });
  const rowH = Math.max(h1, h2, h3, 12) + 8;

  if (isHeader) {
    doc.fillColor('#0B1220').rect(40, y - 2, doc.page.width - 80, rowH).fill();
    doc.fillColor('#42D9D0');
  } else {
    doc.fillColor('#F8FAFC').rect(40, y - 2, doc.page.width - 80, rowH).fill();
    doc.fillColor('#CBD5E1').lineWidth(0.4).moveTo(40, y + rowH - 2).lineTo(doc.page.width - 40, y + rowH - 2).stroke();
    doc.fillColor('#1E293B');
  }

  doc.text(safePdfText(col1), x1, y + 2, { width: w1 });
  doc.text(safePdfText(col2), x2, y + 2, { width: w2 });
  doc.text(safePdfText(col3), x3, y + 2, { width: w3 });
  doc.y = y + rowH + 2;
}

async function generate(): Promise<void> {
  const sourceFiles = gatherSourceInventory();
  const serverFiles = sourceFiles.filter((f) => f === 'server.ts' || f.startsWith('server/'));
  const clientFiles = sourceFiles.filter((f) => f.startsWith('src/'));
  const rootConfigFiles = sourceFiles.filter((f) => !serverFiles.includes(f) && !clientFiles.includes(f));

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const outStream = fs.createWriteStream(OUT_PATH);

  // IMPORTANT: bufferPages stays false/unset so no phantom blank pages are emitted.
  const doc = new PDFDocument({
    size: 'A4',
    margin: 44,
    info: {
      Title: 'RAVO STUDIO - Dossie Completo Sanitizado e Codigo-Fonte',
      Author: 'RAVO STUDIO',
      Subject: 'Memoria consolidada, carta de continuidade, arquitetura e codigo-fonte sanitizado',
    },
  });

  doc.pipe(outStream);

  // --- COVER PAGE ---
  doc.fillColor('#0B1220').rect(0, 0, doc.page.width, doc.page.height).fill();
  doc.fillColor('#42D9D0').rect(44, 68, 64, 5).fill();
  doc.fillColor('#8B5CF6').circle(doc.page.width - 82, 86, 12).fill();

  doc.fillColor('#42D9D0').font('Helvetica-Bold').fontSize(13).text('DOSSIÊ OFICIAL DE CONTINUIDADE', 44, 92);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(38).text('RAVO STUDIO', 44, 118);
  doc.fillColor('#CBD5E1').font('Helvetica').fontSize(14).text(
    'Memória Consolidada, Carta de Continuidade, Arquitetura,\nEstado Real dos Módulos e Apêndice de Código Sanitizado',
    44,
    170,
    { lineGap: 5 }
  );

  doc.roundedRect(44, 270, doc.page.width - 88, 170, 8).fill('#111C31');
  doc.fillColor('#42D9D0').font('Helvetica-Bold').fontSize(10).text('FICHA TÉCNICA DO PACOTE', 64, 290);
  doc.fillColor('#E2E8F0').font('Helvetica').fontSize(10);
  const metaLines = [
    `Data de geração: 23 de dezembro de 2026`,
    `Responsável: Joel Quaresma Biemy (Joel Quaresma Cravid / Cravid Studios)`,
    `Idioma principal: Português europeu (PT-PT)`,
    `Total de ficheiros de código incluídos: ${sourceFiles.length} (${serverFiles.length} servidor, ${clientFiles.length} cliente, ${rootConfigFiles.length} raiz)`,
    `Proteção de segredos: ATIVA — redactSecrets() aplicado antes da escrita`,
    `Ficheiros excluídos: .env*, node_modules, dist, .git, lockfiles, binários e PDFs de entrada`,
  ];
  let my = 314;
  for (const line of metaLines) {
    doc.text(safePdfText(line), 64, my, { width: doc.page.width - 128 });
    my += 19;
  }

  doc.fillColor('#94A3B8').font('Helvetica').fontSize(9.5).text(
    '«Uma estação de trabalho inteligente que transforma intenção em software rastreável.»\n' +
      'Aviso de integridade: módulos planeados e componentes mock/simulados estão explicitamente separados\n' +
      'de funcionalidades implementadas e testadas.',
    44,
    doc.page.height - 130,
    { lineGap: 4 }
  );

  // --- SECTION 1: CONTINUITY LETTER ---
  addSectionHeader(doc, '01', 'Carta de Continuidade (PT-PT)');
  addBody(
    doc,
    'Resumo oficial extraído de /public/assets/ravo-carta-continuidade.md. ' +
      'NÃO recomeçar o planeamento, escolha do nome, visão ou paleta visual.'
  );
  if (fs.existsSync(LETTER_PATH)) {
    const letterRaw = fs.readFileSync(LETTER_PATH, 'utf8');
    const lines = letterRaw.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line === '---') {
        doc.moveDown(0.3);
        continue;
      }
      if (line.startsWith('# ')) {
        continue;
      }
      if (line.startsWith('## ')) {
        addSubHeading(doc, line.replace(/^##\s+/, ''));
        continue;
      }
      if (line.startsWith('### ')) {
        doc.moveDown(0.3);
        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5).text(safePdfText(line.replace(/^###\s+/, '')));
        doc.fillColor('#1F2937').font('Helvetica').fontSize(8.8);
        continue;
      }
      if (line.startsWith('```')) continue;
      if (line.startsWith('- ') || line.startsWith('* ')) {
        addBullet(doc, line.slice(2).replace(/\*\*/g, ''));
        continue;
      }
      doc.fillColor('#1F2937').font('Helvetica').fontSize(8.7).text(safePdfText(line.replace(/\*\*/g, '')), {
        lineGap: 1.8,
      });
    }
  }

  // --- SECTION 2: ARCHITECTURE & INVENTORY ---
  addSectionHeader(doc, '02', 'Arquitetura e Inventário de Ficheiros');
  addSubHeading(doc, 'Separação entre Bases de Código');
  addBullet(
    doc,
    'Base Móvel MVP 0.1 (Expo Router / React Native / NativeWind / AsyncStorage / starter Drizzle+Express, portas 8081/3000): dashboard, projetos, tarefas, atividade, alternância local Supervisionado/Automático e backup JSON.'
  );
  addBullet(
    doc,
    'Base Web/PWA (este repositório): React 19 + Vite 8 + Tailwind CSS v4 + vite-plugin-pwa + Express TypeScript + pdfkit + zod.'
  );
  addBullet(
    doc,
    'Integração futura entre Mobile e Web: exclusivamente via contratos de API autenticados, sem copiar código de PDFs diretamente.'
  );

  addSubHeading(doc, `Inventário Completo Sanitizado (${sourceFiles.length} ficheiros)`);
  doc.font('Courier').fontSize(7.6).fillColor('#1E293B');
  for (const rel of sourceFiles) {
    const stat = fs.statSync(path.join(ROOT, rel));
    const line = `${rel.padEnd(56)} ${String(stat.size).padStart(7)} bytes`;
    doc.text(safePdfText(line), { lineGap: 1.2 });
  }

  // --- SECTION 3: TRUTHFUL MATURITY MATRIX ---
  addSectionHeader(doc, '03', 'Matriz Verdadeira de Estado dos Módulos');
  addBody(
    doc,
    'Distinção estrita entre Planeado, Em desenvolvimento, Implementado, Testado, Validado e Mock/simulado.'
  );
  doc.moveDown(0.5);
  addTableRow(doc, 'Módulo / Capacidade', 'Estado Real', 'Notas e Limites', true);
  const matrix: Array<[string, string, string]> = [
    ['RAVO PROJECTS (projetos/tarefas/histórico)', 'Implementado (Web)', 'Persistência em servidor e cache offline por utilizador.'],
    ['Memória Offline & Sync Idempotente', 'Implementado (Web)', 'src/lib/offlineMemory.ts com fila local e dedup por clientTempId.'],
    ['Redação de Segredos (PDF / JSON / MD)', 'Implementado (Web)', 'redactSecrets() em server/memoryPdf.ts e no cliente; bufferPages=false.'],
    ['RAVO IMPORT (PDF/DOCX/ZIP)', 'Implementado (Web) / Planeado (Mobile)', 'Extração real no servidor Web; pendente de validação nativa no Mobile.'],
    ['RAVO BRAIN / Assistente IA', 'Implementado (Web, server-side)', 'GEMINI_API_KEY apenas no servidor; nunca no cliente nem em PDFs.'],
    ['RAVO CODE & Runner Seguro', 'Implementado (Web)', 'Execução controlada server-side; rever isolamento antes de produção.'],
    ['RAVO AUTOPILOT & Reparação', 'Implementado (Web)', 'Modo supervisionado exige aprovação humana para ações críticas.'],
    ['RAVO SHIELD & Cofre de Segredos', 'Implementado (Web)', 'Garantir MASTER_KEY persistente em env; não usar chave efémera.'],
    ['RAVO BUILD (APK debug Capacitor)', 'Preparação de build', 'Scaffolding debug apenas; NÃO equivale a AAB assinado Play Store.'],
    ['Firebase Auth + Firestore Sync Cloud', 'Por validar (contradição doc.)', 'Validar login, isolamento por utilizador, reconexão e recuperação.'],
    ['RAVO GAME LAB (GPU cloud / streaming)', 'Mock/simulado', 'Sem GPU cloud nem compilação remota Unity/Unreal real ligada.'],
    ['RAVO REVERSE ENGINEERING', 'Proposta / uso autorizado', 'Apenas para projetos do utilizador ou devidamente autorizados.'],
    ['Between Lives (Unity/Godot mobile)', 'Em desenvolvimento (design)', 'Snippets C#/GDScript/C++ nos PDFs são protótipos, não builds móveis.'],
  ];
  for (const [m, s, n] of matrix) {
    addTableRow(doc, m, s, n);
  }

  // --- SECTION 4: GAME ECOSYSTEM, BETWEEN LIVES & CRAVIA AI ---
  addSectionHeader(doc, '04', 'Ecossistema de Jogos, Between Lives e CRAVIA AI');
  addSubHeading(doc, 'RAVO Game Development Ecosystem');
  addBullet(doc, 'Arquitetura em 3 níveis: motores externos (Unity/Unreal/Godot), inteligência e ferramentas RAVO, produção automática (AUTOPILOT, BUILD, TEST LAB, OPTIMIZER) e camada transversal de segurança, custos e versionamento.');
  addBullet(doc, 'Classificação de entrega: L0 (especificado), L1 (gerado), L2 (abre no motor), L3 (compila), L4 (executa), L5 (testado), L6 (validado).');
  addBullet(doc, 'Catálogo de módulos: GAME CORE, WORLD, LIFE, BRAIN, QUEST, BATTLE, ECONOMY, PHYSICS, ANIMATION, GENERATOR, MULTIPLAYER, OPTIMIZER, TEST LAB, CREATOR, AUTO BUILD, REVERSE ENGINEERING.');
  addBullet(doc, 'Metas Android de desempenho: Baixo 30 FPS, Médio 30–60 FPS, Alto 60 FPS (ajustáveis por género e hardware).');
  addBullet(doc, 'Referências comerciais apenas para estudo técnico e de mecânicas — zero cópia de propriedade intelectual.');

  addSubHeading(doc, 'Between Lives: Where It All Begins (Cravid Virtual World)');
  addBullet(doc, 'Criador: Joel Quaresma Cravid (Biemy / Cravid Studios). Slogan: «Você não está nascendo. Está voltando.»');
  addBullet(doc, 'Alvo Android planeado: 800 MB–1,2 GB, Unity URP, modelos low-poly PBR, iluminação baked.');
  addBullet(doc, '6 bairros: Bairro das Marés (#1A1A1A/#4E5452/#D4A373), Vila do Horizonte (#F0F0F0/#00F2FF/#121212), Jardim das Sombras, Margem das Vozes, Dimensão Fragmentada, Zona Branca.');
  addBullet(doc, 'Entidade lendária: El Biemy (macacão vermelho, máscara, Livro dos Vivos e Não Vistos, glitch #FF0055, relógio e água).');
  addBullet(doc, 'NPCs principais: Manuel, Zara, Jonas, Iasmim, Tião, Dona Beca, Sora, Isaura, Homem dos Ecos, Caleb, Neka. Pets: Doggo, Mimi, Tico.');
  addBullet(doc, 'Sistemas: Karma (Integridade vs. Audácia), skills (Eco-Localização, Mimetismo Digital, Sobrecarga de Pulso, Manipulação de Mercado), telemóvel diegético Link-OS (Soul-Scan), RedWise (online) e Red-WiFi (local 4–10 jogadores), 4 barras de sobrevivência + Pulso Emocional + Sentar e Respirar, ciclo 24 min reais = 1 dia, Provas Nacionais (Cidadão Consciente, moeda Livs), CTI/SWAT/UCA/FOI/UPR, stealth/hacking (Glitch-Tap + Protocolo de Adrenalina), checkpoints diegéticos (O Sono da Alma), reencarnação/New Game+ e 5 finais (Realização, Fuga, Reversão, Eterno, Revelação).');

  addSubHeading(doc, 'CRAVIA AI (Resumo Conceitual)');
  addBullet(doc, 'Mundo aberto urbano de ação e simulação social com mistério central (Fenda), Hunters, facções, combate corporal (Boxe, Taekwondo, Muay Thai, Jiu-Jitsu, Karatê, Krav Maga), progressão níveis 1–100 e plano de Vertical Slice.');

  // --- SECTION 5: API CONTRACT OVERVIEW ---
  addSectionHeader(doc, '05', 'Contratos de API e Sincronização Offline');
  addBody(doc, 'Principais rotas de memória, projetos e segurança consumidas pelo cliente Web e preparadas para futura ponte Mobile:');
  doc.moveDown(0.4);
  addTableRow(doc, 'Endpoint', 'Finalidade', 'Garantia / Contrato', true);
  addTableRow(doc, 'GET /api/projects', 'Listar projetos do utilizador', 'Autenticado via Bearer token; alimenta cache offline.');
  addTableRow(doc, 'GET /api/projects/:id', 'Obter detalhe, tarefas, memórias e ficheiros', 'Snapshot completo salvo em localStorage por userId.');
  addTableRow(doc, 'POST /api/projects/:id/memories/sync', 'Sincronizar criações offline em lote', 'Até 100 entradas; idempotente por (projectId, clientTempId).');
  addTableRow(doc, 'PATCH /api/projects/:id/memories/:memoryId', 'Atualizar memória existente', 'Validação de categoria, título e conteúdo no servidor.');
  addTableRow(doc, 'DELETE /api/projects/:id/memories/:memoryId', 'Eliminar memória', 'Requer confirmação/autenticação; sincronizado a partir da fila.');
  addTableRow(doc, 'GET /api/projects/:id/memories/pdf', 'Exportar PDF de memória do projeto', 'Texto e título passam por redactSecrets(); bufferPages=false.');

  // --- SECTION 6: SANITIZED SOURCE CODE APPENDIX ---
  addSectionHeader(doc, '06', `Apêndice de Código-Fonte Sanitizado (${sourceFiles.length} ficheiros)`);
  addBody(
    doc,
    'Todos os ficheiros abaixo foram processados por redactSecrets() antes da escrita neste PDF. ' +
      'Nenhum ficheiro .env*, binário, lockfile ou credencial real foi incluído.'
  );

  for (const rel of sourceFiles) {
    const abs = path.join(ROOT, rel);
    const raw = fs.readFileSync(abs, 'utf8');
    const clean = safePdfText(raw);

    if (doc.y > doc.page.height - 110) {
      doc.addPage();
      doc.y = 44;
    } else {
      doc.moveDown(0.8);
    }

    const barY = doc.y;
    doc.fillColor('#0F172A').rect(40, barY, doc.page.width - 80, 16).fill();
    doc.fillColor('#42D9D0').font('Courier-Bold').fontSize(8).text(safePdfText(rel), 46, barY + 4, {
      width: doc.page.width - 92,
      lineBreak: false,
    });
    doc.y = barY + 20;

    doc.fillColor('#111827').font('Courier').fontSize(6.2);
    const lines = clean.split('\n');
    for (const line of lines) {
      if (doc.y > doc.page.height - 46) {
        doc.addPage();
        doc.y = 42;
        doc.fillColor('#111827').font('Courier').fontSize(6.2);
      }
      doc.text(line === '' ? ' ' : line, 42, doc.y, {
        width: doc.page.width - 84,
        lineGap: 0.5,
      });
    }
  }

  doc.end();

  await new Promise<void>((resolve, reject) => {
    outStream.on('finish', () => resolve());
    outStream.on('error', reject);
  });

  const stat = fs.statSync(OUT_PATH);
  console.log(
    JSON.stringify({
      ok: true,
      out: OUT_PATH,
      bytes: stat.size,
      fileCount: sourceFiles.length,
    })
  );
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
