import { useState } from 'react';
import { Code2, Download, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadProtectedFile } from '../lib/api.ts';

type MaturityStatus =
  | 'testado'
  | 'implementado'
  | 'em_desenvolvimento'
  | 'mock_prototipo'
  | 'planeado';

interface RoadmapItem {
  area: string;
  capability: string;
  status: MaturityStatus;
  detail: string;
}

const STATUS_META: Record<MaturityStatus, { label: string; tone: string }> = {
  testado: {
    label: 'Testado no RAVO',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  implementado: {
    label: 'Implementado',
    tone: 'text-sky-700 dark:text-sky-400',
  },
  em_desenvolvimento: {
    label: 'Em evolução',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  mock_prototipo: {
    label: 'Protótipo / Simulação',
    tone: 'text-violet-700 dark:text-violet-400',
  },
  planeado: {
    label: 'Planeado (fora do runtime)',
    tone: 'text-slate-500 dark:text-slate-400',
  },
};

const ROADMAP_ITEMS: RoadmapItem[] = [
  {
    area: 'Núcleo & Projetos',
    capability: 'Workspace persistente, templates (6) e snapshots com rollback',
    status: 'testado',
    detail: 'Templates blank, PWA, Node API, Python, Jogo HTML5 e Estratégia 6×6 criam ficheiros e testes executáveis.',
  },
  {
    area: 'Identidade Precision Tech',
    capability: 'Ícone oficial R+faísca, fundos Desktop/Android e tema escuro-primeiro',
    status: 'implementado',
    detail: 'Ativos oficiais extraídos do PDF (#0B1220, #0F1A2E, #00E5FF, #E6C26E, #F1F5F9) otimizados em PNG/WebP para PWA e Android.',
  },
  {
    area: 'Ambientes de Ciclo',
    capability: 'Desenvolvimento (ciano), Testes (âmbar) e Produção (verde controlado)',
    status: 'implementado',
    detail: 'Filtro no Dashboard, seletor no cabeçalho do Workspace, registo em auditoria e lembrete pré-entrega em Produção.',
  },
  {
    area: 'Memória Offline',
    capability: 'Cache local, fila de criação/edição/eliminação e sync idempotente',
    status: 'implementado',
    detail: 'Usa clientTempId para evitar duplicação ao regressar à rede; exporta Markdown, JSON e PDF.',
  },
  {
    area: 'Runner Isolado',
    capability: 'Execução Node/NPM/Python sem shell e diagnóstico em português',
    status: 'testado',
    detail: 'Bloqueia flags de eval inline e metacaracteres; devolve diagnosisPt em erros comuns.',
  },
  {
    area: 'Segurança RAVO SHIELD',
    capability: 'Cofre AES-256-GCM, JWT, ownership por projeto e chaves efémeras CSPRNG',
    status: 'testado',
    detail: 'Sem fallback previsível por cwd; estado de JWT_SECRET e MASTER_KEY visível em Segurança.',
  },
  {
    area: 'Auditoria & Entrega',
    capability: 'Scanner de segredos/Zero-Ads, XSS, viewport e ZIP portátil sem lock-in',
    status: 'testado',
    detail: 'Gera relatório pré-entrega real antes de empacotar código, MANIFEST.json e REPORT.md.',
  },
  {
    area: 'Exportação PDF',
    capability: 'Memória do projeto e Dossiê consolidado (PDFKit sem páginas em branco)',
    status: 'testado',
    detail: 'Renderização direta com bufferPages: false e texto Latin-1 compatível com acentos PT.',
  },
  {
    area: 'Android / Capacitor',
    capability: 'Pacote Capacitor + workflow GitHub Actions para APK',
    status: 'implementado',
    detail: 'A compilação binária real do APK acontece no GitHub Actions ou PC local com Android SDK.',
  },
  {
    area: 'Performance & Escala',
    capability: 'Persistência assíncrona compacta em lote + compressão gzip na API',
    status: 'testado',
    detail: 'Escritas atómicas coalescidas (120ms) com flush síncrono no encerramento e gzip built-in (zlib) para payloads ≥ 1KB.',
  },
  {
    area: 'Zero-Ads & Modo Foco',
    capability: 'Bloqueio automático em Produção + silenciador de popups não críticos',
    status: 'testado',
    detail: 'Promoção para Produção (HTTP 409) bloqueia segredos expostos ou SDKs de anúncios; Modo Foco no cabeçalho reduz distrações.',
  },
  {
    area: 'Permissões Granulares',
    capability: 'Políticas auto / ask / deny por ação (ler, editar, testar, apagar, prod)',
    status: 'implementado',
    detail: 'Configurável por projeto no cabeçalho do Workspace e registado no log de auditoria.',
  },
  {
    area: 'Contrato API (Expo Mobile)',
    capability: 'Especificação JSON em GET /api/contract para ligar o app móvel',
    status: 'implementado',
    detail: 'Mantém a base Expo Mobile separada da base Web/PWA, partilhando o mesmo backend sem duplicação.',
  },
  {
    area: 'Assistente, Raciocínio & Voz',
    capability: 'Histórico persistente, raciocínio separado, mãos-livres PT e glossário offline',
    status: 'implementado',
    detail: 'Conversas guardadas no servidor por projeto; modo Raciocínio separa passos lógicos, resposta e próximo passo.',
  },
  {
    area: 'Game Lab: RAVO TEST LAB',
    capability: 'Suite determinística automatizada para LIFE+QUEST, Estratégia 6×6 e workspace',
    status: 'testado',
    detail: 'Verifica seeds determinísticas, avanço de relógio/turno, ausência de eval() e ponto de entrada executável.',
  },
  {
    area: 'Game Lab: Godot 4 / Unity / Unreal',
    capability: 'Scaffolds L1, regra rígida de maturidade e bridge remota de comandos PT',
    status: 'mock_prototipo',
    detail: 'Streaming real de GPU para editores Unity/Unreal exige estação dedicada externa; L2+ exige build nativo verificado.',
  },
  {
    area: 'Reverse Audit Ético',
    capability: 'Inventário de 6 secções sob confirmação explícita de autorização',
    status: 'implementado',
    detail: 'Analisa apenas metadados e ficheiros pertencentes/autorizados pelo utilizador.',
  },
  {
    area: 'Base de Dados Cloud & Sync',
    capability: 'Firebase Firestore / PostgreSQL para sync multi-dispositivo real',
    status: 'planeado',
    detail: 'Ainda não provisionado neste runtime; atualmente usa armazenamento local no servidor com sync de memória offline via clientTempId.',
  },
  {
    area: 'Cloud GPU & Billing Real',
    capability: 'Provisionamento automático de VMs GPU e faturação real',
    status: 'planeado',
    detail: 'Atualmente apenas proteção explícita confirmPaid e estimativa informativa de custos.',
  },
];

export function RoadmapPage() {
  const { localOnlyMode } = useAuth();
  const { notify } = useToast();
  const [filter, setFilter] = useState<'all' | MaturityStatus>('all');
  const [exporting, setExporting] = useState(false);

  const visible =
    filter === 'all' ? ROADMAP_ITEMS : ROADMAP_ITEMS.filter((i) => i.status === filter);

  const countByStatus = (s: MaturityStatus) =>
    ROADMAP_ITEMS.filter((item) => item.status === s).length;

  const handleExportDossier = async () => {
    setExporting(true);
    try {
      await downloadProtectedFile('/api/dossier/pdf', 'ravo-studio-dossie.pdf');
      notify('success', 'Dossiê PDF consolidado descarregado');
    } catch (err) {
      notify('error', 'Erro ao exportar PDF', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(false);
    }
  };

  const handleExportContract = async () => {
    try {
      const data = await apiRequest<Record<string, unknown>>('/api/contract');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ravo-api-contract.json';
      a.click();
      URL.revokeObjectURL(url);
      notify('success', 'Contrato API descarregado (ravo-api-contract.json)');
    } catch (err) {
      notify('error', 'Erro ao obter contrato API', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
            REGRA DE RIGOR · TRANSPARÊNCIA TOTAL
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Estado Real & Mapa de Maturidade
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Nenhuma funcionalidade simulada ou planeada é apresentada como concluída em produção. Esta matriz distingue exatamente o que corre hoje no RAVO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportContract()}
            disabled={localOnlyMode}
            title={localOnlyMode ? 'Requer servidor online do RAVO STUDIO' : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-[#F1F5F9]"
          >
            <Code2 className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
            Contrato API (Expo)
          </button>
          <button
            type="button"
            onClick={() => void handleExportDossier()}
            disabled={localOnlyMode || exporting}
            title={localOnlyMode ? 'Requer servidor online do RAVO STUDIO' : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'A gerar PDF...' : 'Exportar Dossiê PDF'}
          </button>
        </div>
      </div>

      {localOnlyMode ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0F1A2E] dark:text-slate-300">
          Modo local ativo: a matriz de capacidades funciona normalmente offline. Os botões de exportação de Contrato API e PDF ficam disponíveis com o servidor online.
        </p>
      ) : null}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(Object.keys(STATUS_META) as MaturityStatus[]).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter((prev) => (prev === status ? 'all' : status))}
            className={`rounded-2xl border p-4 text-left transition ${
              filter === status
                ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <p className="tabular-nums font-display text-2xl font-bold text-slate-900 dark:text-white">
              {countByStatus(status)}
            </p>
            <p className={`mt-1 text-xs font-semibold ${STATUS_META[status].tone}`}>
              {STATUS_META[status].label}
            </p>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Matriz de Capacidades ({visible.length})
          </div>
          {filter !== 'all' ? (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Mostrar todas
            </button>
          ) : null}
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {visible.map((item) => (
            <div
              key={`${item.area}-${item.capability}`}
              className="grid gap-2 px-5 py-4 sm:grid-cols-12 sm:items-center sm:gap-4"
            >
              <div className="sm:col-span-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {item.area}
                </p>
              </div>
              <div className="sm:col-span-6">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.capability}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{item.detail}</p>
              </div>
              <div className="sm:col-span-3 sm:text-right">
                <span className={`text-xs font-bold ${STATUS_META[item.status].tone}`}>
                  {STATUS_META[item.status].label}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
