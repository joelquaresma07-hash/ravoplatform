import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  LayoutGrid,
  Monitor,
  Plus,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { SourceFile } from '../../types.ts';

type BlockType = 'hero' | 'metricas' | 'recursos' | 'contacto' | 'rodape';

interface BuilderBlock {
  id: string;
  type: BlockType;
  title: string;
  subtitle: string;
  ctaText: string;
  itemsText: string;
}

interface TabBuilderProps {
  projectId: string;
  projectName: string;
  onFilesChanged: () => void;
}

const ACCENT_PALETTES = [
  { label: 'Esmeralda', hex: '#047857' },
  { label: 'Petróleo', hex: '#0f766e' },
  { label: 'Cobalto', hex: '#1d4ed8' },
  { label: 'Ardósia', hex: '#334155' },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtmlDocument(
  projectName: string,
  accentHex: string,
  blocks: BuilderBlock[],
): string {
  const sectionsHtml = blocks
    .map((b) => {
      const items = b.itemsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      if (b.type === 'hero') {
        return `<section class="hero">
  <div class="wrap">
    <h1>${escapeHtml(b.title)}</h1>
    <p class="lead">${escapeHtml(b.subtitle)}</p>
    ${b.ctaText ? `<a href="#contacto" class="btn">${escapeHtml(b.ctaText)}</a>` : ''}
  </div>
</section>`;
      }

      if (b.type === 'metricas') {
        const cards = items
          .map((line) => {
            const [val, label] = line.split('|').map((s) => s.trim());
            return `<div class="stat"><div class="stat-val">${escapeHtml(val || '—')}</div><div class="stat-lbl">${escapeHtml(label || '')}</div></div>`;
          })
          .join('');
        return `<section class="section wrap">
  <h2>${escapeHtml(b.title)}</h2>
  <p class="sub">${escapeHtml(b.subtitle)}</p>
  <div class="grid-3">${cards}</div>
</section>`;
      }

      if (b.type === 'recursos') {
        const cards = items
          .map((line) => {
            const [name, desc] = line.split('|').map((s) => s.trim());
            return `<article class="card"><h3>${escapeHtml(name || 'Funcionalidade')}</h3><p>${escapeHtml(desc || '')}</p></article>`;
          })
          .join('');
        return `<section class="section wrap">
  <h2>${escapeHtml(b.title)}</h2>
  <p class="sub">${escapeHtml(b.subtitle)}</p>
  <div class="grid-3">${cards}</div>
</section>`;
      }

      if (b.type === 'contacto') {
        return `<section id="contacto" class="section wrap">
  <div class="panel">
    <h2>${escapeHtml(b.title)}</h2>
    <p class="sub">${escapeHtml(b.subtitle)}</p>
    <form class="form" onsubmit="event.preventDefault(); document.getElementById('form-status').textContent='Pedido registado com sucesso.';">
      <input type="text" required placeholder="O seu nome" />
      <input type="email" required placeholder="o.seu@email.pt" />
      <textarea rows="3" placeholder="Como podemos ajudar?"></textarea>
      <button type="submit" class="btn">${escapeHtml(b.ctaText || 'Enviar')}</button>
      <p id="form-status" class="status-msg"></p>
    </form>
  </div>
</section>`;
      }

      return `<footer class="footer wrap">
  <strong>${escapeHtml(b.title)}</strong>
  <p>${escapeHtml(b.subtitle)}</p>
</footer>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(projectName)} — RAVO Builder</title>
    <style>
      :root { --accent: ${accentHex}; --bg: #f8fafc; --ink: #0f172a; --muted: #475569; --card: #ffffff; --border: #e2e8f0; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.55; }
      .wrap { max-width: 960px; margin: 0 auto; padding: 0 20px; }
      .hero { padding: 56px 0 44px; background: linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%); border-bottom: 1px solid var(--border); }
      .hero h1 { font-size: clamp(1.75rem, 4vw, 2.6rem); letter-spacing: -0.02em; margin-bottom: 12px; }
      .lead { color: var(--muted); font-size: 1.05rem; max-width: 60ch; margin-bottom: 22px; }
      .btn { display: inline-block; background: var(--accent); color: #fff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600; border: 0; cursor: pointer; font-size: 0.95rem; }
      .section { padding: 40px 20px; }
      .section h2 { font-size: 1.45rem; margin-bottom: 6px; }
      .sub { color: var(--muted); margin-bottom: 20px; font-size: 0.95rem; }
      .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; }
      .card, .stat, .panel { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; }
      .stat-val { font-size: 1.65rem; font-weight: 800; color: var(--accent); }
      .stat-lbl { color: var(--muted); font-size: 0.85rem; margin-top: 4px; }
      .card h3 { font-size: 1rem; margin-bottom: 6px; }
      .card p { font-size: 0.9rem; color: var(--muted); }
      .form { display: grid; gap: 10px; max-width: 460px; }
      .form input, .form textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; font: inherit; }
      .status-msg { color: var(--accent); font-size: 0.85rem; font-weight: 600; min-height: 18px; }
      .footer { padding: 28px 20px 44px; border-top: 1px solid var(--border); color: var(--muted); font-size: 0.85rem; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
    </style>
  </head>
  <body>
${sectionsHtml}
  </body>
</html>`;
}

export function TabBuilder({ projectId, projectName, onFilesChanged }: TabBuilderProps) {
  const { notify } = useToast();
  const [accentHex, setAccentHex] = useState('#047857');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);

  const [blocks, setBlocks] = useState<BuilderBlock[]>([
    {
      id: 'blk_1',
      type: 'hero',
      title: projectName,
      subtitle: 'Produto digital estruturado em português, pronto para telemóvel Android e computador.',
      ctaText: 'Começar Agora',
      itemsText: '',
    },
    {
      id: 'blk_2',
      type: 'metricas',
      title: 'Indicadores principais',
      subtitle: 'Visão rápida de desempenho e entregas verificáveis.',
      ctaText: '',
      itemsText: '100% | Código portátil\n< 2s | Arranque móvel\nPT | Idioma nativo',
    },
    {
      id: 'blk_3',
      type: 'recursos',
      title: 'Capacidades incluídas',
      subtitle: 'Blocos modulares prontos a exportar.',
      ctaText: '',
      itemsText:
        'Gestão Integrada | Tarefas e progresso sincronizados\nTestes Automáticos | Execução isolada com relatório\nExportação Aberta | ZIP completo sem aprisionamento',
    },
    {
      id: 'blk_4',
      type: 'rodape',
      title: projectName,
      subtitle: 'Construído com RAVO BUILDER',
      ctaText: '',
      itemsText: '',
    },
  ]);

  const generatedHtml = useMemo(
    () => buildHtmlDocument(projectName, accentHex, blocks),
    [projectName, accentHex, blocks],
  );

  const addBlock = (type: BlockType) => {
    const id = `blk_${Date.now()}`;
    const defaults: Record<BlockType, Omit<BuilderBlock, 'id'>> = {
      hero: {
        type: 'hero',
        title: 'Secção Principal',
        subtitle: 'Descreva a proposta de valor do seu produto em português claro.',
        ctaText: 'Saber mais',
        itemsText: '',
      },
      metricas: {
        type: 'metricas',
        title: 'Métricas de Impacto',
        subtitle: 'Resultados medidos após verificação.',
        ctaText: '',
        itemsText: '24/7 | Disponibilidade\n0 | Lock-in\n99% | Cobertura de testes',
      },
      recursos: {
        type: 'recursos',
        title: 'Funcionalidades',
        subtitle: 'O que esta aplicação entrega ao utilizador final.',
        ctaText: '',
        itemsText: 'Rapidez | Interface leve para Android\nSegurança | Controlo de acessos e cofre',
      },
      contacto: {
        type: 'contacto',
        title: 'Fale connosco',
        subtitle: 'Envie uma mensagem para validar o protótipo.',
        ctaText: 'Enviar Mensagem',
        itemsText: '',
      },
      rodape: {
        type: 'rodape',
        title: projectName,
        subtitle: 'Todos os direitos reservados.',
        ctaText: '',
        itemsText: '',
      },
    };
    setBlocks((prev) => [...prev, { id, ...defaults[type] }]);
  };

  const updateBlock = (id: string, patch: Partial<BuilderBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const saveToWorkspace = async () => {
    setSaving(true);
    try {
      await apiRequest<SourceFile>(`/api/projects/${projectId}/code/file`, {
        method: 'PUT',
        body: { path: 'index.html', content: generatedHtml },
      });
      notify(
        'success',
        'RAVO BUILDER gravado',
        'O ficheiro index.html foi atualizado no workspace do projeto.',
      );
      onFilesChanged();
    } catch (err) {
      notify('error', 'Erro ao gravar HTML', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">RAVO BUILDER — Compositor Visual</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monte blocos visuais sem programar e grave diretamente para index.html no workspace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            {ACCENT_PALETTES.map((p) => (
              <button
                key={p.hex}
                type="button"
                onClick={() => setAccentHex(p.hex)}
                title={p.label}
                aria-label={`Cor ${p.label}`}
                className={`h-7 w-7 rounded-lg transition ${
                  accentHex === p.hex ? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white' : ''
                }`}
                style={{ backgroundColor: p.hex }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => void saveToWorkspace()}
            disabled={saving || blocks.length === 0}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'A gravar...' : 'Gravar para index.html'}
          </button>
        </div>
      </div>

      {/* Main split: Blocks composer + Live Preview */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Blocks Column */}
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Adicionar bloco
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(
                [
                  { type: 'hero', label: 'Hero' },
                  { type: 'metricas', label: 'Métricas' },
                  { type: 'recursos', label: 'Recursos' },
                  { type: 'contacto', label: 'Contacto' },
                  { type: 'rodape', label: 'Rodapé' },
                ] as const
              ).map((b) => (
                <button
                  key={b.type}
                  type="button"
                  onClick={() => addBlock(b.type)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-600" />
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {blocks.map((block, index) => (
              <div
                key={block.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {index + 1}. {block.type}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveBlock(index, -1)}
                      disabled={index === 0}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                      aria-label="Mover para cima"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(index, 1)}
                      disabled={index === blocks.length - 1}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                      aria-label="Mover para baixo"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/50"
                      aria-label="Remover bloco"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5">
                  <input
                    type="text"
                    value={block.title}
                    onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                    placeholder="Título do bloco"
                    className="min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={block.subtitle}
                    onChange={(e) => updateBlock(block.id, { subtitle: e.target.value })}
                    placeholder="Subtítulo ou descrição"
                    className="min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                  />
                  {(block.type === 'hero' || block.type === 'contacto') && (
                    <input
                      type="text"
                      value={block.ctaText}
                      onChange={(e) => updateBlock(block.id, { ctaText: e.target.value })}
                      placeholder="Texto do botão (CTA)"
                      className="min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                    />
                  )}
                  {(block.type === 'metricas' || block.type === 'recursos') && (
                    <div>
                      <p className="mb-1 text-[11px] text-slate-500">
                        Um item por linha no formato: Título | Descrição
                      </p>
                      <textarea
                        rows={3}
                        value={block.itemsText}
                        onChange={(e) => updateBlock(block.id, { itemsText: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Preview Column */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Eye className="h-4 w-4 text-emerald-600" />
              Pré-visualização em direto (index.html)
            </span>
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setPreviewMode('desktop')}
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                  previewMode === 'desktop'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('mobile')}
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                  previewMode === 'mobile'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Android 375px
              </button>
            </div>
          </div>

          <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 dark:border-slate-800 dark:bg-slate-950">
            <iframe
              title="Pré-visualização RAVO Builder"
              sandbox="allow-scripts"
              srcDoc={generatedHtml}
              className={`h-[520px] rounded-lg border border-slate-200 bg-white transition-all dark:border-slate-700 ${
                previewMode === 'mobile' ? 'w-[375px]' : 'w-full'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
