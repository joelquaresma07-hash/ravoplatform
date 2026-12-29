import PDFDocument from 'pdfkit';
import type { MemoryEntry, Project, SourceFile, TaskItem } from './types.ts';

function collectPdf(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export function redactSecrets(input: string): string {
  return String(input ?? '')
    .replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
      '[REDACTED_PRIVATE_KEY]'
    )
    .replace(
      /AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9\-_]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9\-]{10,}|AKIA[0-9A-Z]{16}/g,
      '[REDACTED_KEY]'
    )
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
      '[REDACTED_JWT]'
    )
    .replace(/(:\/\/[^:/\s@]+:)([^@/\s]+)(@)/g, '$1[REDACTED]$3')
    .replace(
      /((?:GEMINI_API_KEY|API[_-]?KEY|MASTER[_-]?KEY|JWT_SECRET|CLIENT[_-]?SECRET|PRIVATE[_-]?KEY|SECRET|TOKEN|PASSWORD)\s*[:=]\s*(['"]?))([^\s'",;\n]{6,})(\2)/gi,
      '$1[REDACTED]$4'
    );
}

function safeText(input: string, max = 4000): string {
  return redactSecrets(String(input ?? ''))
    .replace(/\r\n/g, '\n')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, ' ')
    .slice(0, max);
}

export async function generateProjectMemoryPdf(params: {
  project: Project;
  tasks: TaskItem[];
  memories: MemoryEntry[];
  sourceFiles: SourceFile[];
}): Promise<Buffer> {
  const { project, tasks, memories, sourceFiles } = params;
  // IMPORTANT: bufferPages stays false so no phantom blank pages are ever emitted.
  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: `RAVO STUDIO - Memoria de Projeto - ${safeText(project.name, 90)}`,
      Author: 'RAVO STUDIO',
    },
  });

  // Header band
  doc.rect(0, 0, doc.page.width, 92).fill('#0B1220');
  doc
    .fillColor('#00E5FF')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('RAVO STUDIO · MEMORIA TECNICA DO PROJETO', 48, 28);
  doc
    .fillColor('#F1F5F9')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(safeText(project.name, 90), 48, 46, { width: doc.page.width - 96 });

  doc.y = 112;
  doc.fillColor('#0F172A').font('Helvetica').fontSize(10);
  doc.text(`Target: ${project.target.toUpperCase()}  |  Modo: ${project.mode}  |  Estado: ${project.status}`);
  doc.text(`Gerado em: ${new Date().toLocaleString('pt-PT')}`);
  if (project.description) {
    doc.moveDown(0.5);
    doc.fillColor('#334155').text(safeText(project.description, 1000));
  }

  // Summary row
  doc.moveDown(1);
  doc
    .fillColor('#0B1220')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text('Resumo do Estado Real');
  doc.moveDown(0.3);
  const doneCount = tasks.filter((t) => t.status === 'concluida').length;
  doc
    .fillColor('#334155')
    .font('Helvetica')
    .fontSize(10)
    .text(
      `Tarefas concluídas: ${doneCount}/${tasks.length}  ·  Ficheiros no workspace: ${sourceFiles.length}  ·  Registos de memória: ${memories.length}`,
    );

  // Tasks section
  doc.moveDown(1);
  doc.fillColor('#0B1220').font('Helvetica-Bold').fontSize(13).text('Plano de Tarefas');
  doc.moveDown(0.3);
  if (tasks.length === 0) {
    doc.fillColor('#64748B').font('Helvetica-Oblique').fontSize(10).text('Sem tarefas registadas.');
  } else {
    for (const t of tasks.slice(0, 40)) {
      if (doc.y > doc.page.height - 90) doc.addPage();
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`[${t.priority}] ${safeText(t.title, 140)} (${t.status})`);
      if (t.acceptanceCriteria) {
        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(9)
          .text(`Critério: ${safeText(t.acceptanceCriteria, 260)}`);
      }
      doc.moveDown(0.35);
    }
  }

  // Memories section
  doc.moveDown(0.8);
  if (doc.y > doc.page.height - 100) doc.addPage();
  doc.fillColor('#0B1220').font('Helvetica-Bold').fontSize(13).text('Decisões e Memória Técnica');
  doc.moveDown(0.3);
  if (memories.length === 0) {
    doc.fillColor('#64748B').font('Helvetica-Oblique').fontSize(10).text('Sem registos de memória.');
  } else {
    for (const m of memories.slice(0, 50)) {
      if (doc.y > doc.page.height - 100) doc.addPage();
      doc
        .fillColor('#047857')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(`${m.category.toUpperCase()}  ·  ${new Date(m.updatedAt || m.createdAt).toLocaleString('pt-PT')}`);
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(safeText(m.title, 160));
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9.5)
        .text(safeText(m.content, 1200));
      doc.moveDown(0.5);
    }
  }

  // File index
  if (sourceFiles.length > 0) {
    doc.moveDown(0.6);
    if (doc.y > doc.page.height - 100) doc.addPage();
    doc.fillColor('#0B1220').font('Helvetica-Bold').fontSize(13).text('Índice de Ficheiros');
    doc.moveDown(0.3);
    doc.font('Courier').fontSize(9).fillColor('#334155');
    for (const f of sourceFiles.slice(0, 60)) {
      if (doc.y > doc.page.height - 60) doc.addPage();
      doc.text(`- ${safeText(f.path, 120)} (${f.language}, ${f.content.length} bytes)`);
    }
  }

  return collectPdf(doc);
}

export async function generateStudioDossierPdf(params: {
  userName: string;
  projects: Array<{ project: Project; tasks: TaskItem[]; memories: MemoryEntry[]; fileCount: number }>;
}): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: 'RAVO STUDIO - Dossie Consolidado',
      Author: 'RAVO STUDIO',
    },
  });

  doc.rect(0, 0, doc.page.width, 110).fill('#0B1220');
  doc.fillColor('#00E5FF').font('Helvetica-Bold').fontSize(10).text('RAVO STUDIO · DOSSIE CONSOLIDADO', 48, 30);
  doc.fillColor('#F1F5F9').font('Helvetica-Bold').fontSize(22).text('Engenharia inteligente, onde estiveres.', 48, 50);
  doc.fillColor('#94A3B8').font('Helvetica').fontSize(10).text(`Utilizador: ${safeText(params.userName, 60)}  ·  ${new Date().toLocaleString('pt-PT')}`, 48, 82);

  doc.y = 132;
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13).text(`Portfólio de Projetos (${params.projects.length})`);
  doc.moveDown(0.4);

  if (params.projects.length === 0) {
    doc.fillColor('#64748B').font('Helvetica-Oblique').fontSize(10).text('Sem projetos registados.');
  } else {
    for (const item of params.projects) {
      if (doc.y > doc.page.height - 110) doc.addPage();
      const done = item.tasks.filter((t) => t.status === 'concluida').length;
      doc.fillColor('#0B1220').font('Helvetica-Bold').fontSize(12).text(safeText(item.project.name, 100));
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(9.5)
        .text(
          `Target: ${item.project.target}  |  Modo: ${item.project.mode}  |  Estado: ${item.project.status}  |  Tarefas: ${done}/${item.tasks.length}  |  Ficheiros: ${item.fileCount}  |  Memórias: ${item.memories.length}`,
        );
      if (item.project.description) {
        doc.fillColor('#334155').fontSize(9.5).text(safeText(item.project.description, 400));
      }
      doc.moveDown(0.6);
    }
  }

  return collectPdf(doc);
}
