import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Info, KeyRound, RefreshCw, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { ANGOLA_STORE_REALITY } from '../lib/ravo-build-domain.ts';
import {
  ECPM_COMPARISON_DATA,
  POCKETSFLOW_HONESTY_COPY,
  TRANSPARENT_PLANS_MATRIX,
} from '../lib/ravo-payout-domain.ts';
import type { PlanTier, UsageResponse } from '../types.ts';

const METRIC_META: Array<{
  key: keyof UsageResponse['usage'];
  label: string;
  description: string;
}> = [
  {
    key: 'autopilot_runs',
    label: 'Execuções Autopilot',
    description: 'Ciclos automáticos de planeamento, geração, execução e reparação.',
  },
  {
    key: 'ai_calls',
    label: 'Chamadas de IA',
    description: 'Análises RAVO BRAIN, consultas à Equipa IA, Explicações e Auditoria.',
  },
  {
    key: 'builds',
    label: 'Verificações de Build',
    description: 'Verificação sintática, execução de testes e documentação automática.',
  },
  {
    key: 'uploads',
    label: 'Importações e URLs',
    description: 'Uploads de PDF, DOCX, ZIP, imagens e páginas públicas analisadas.',
  },
  {
    key: 'deliveries',
    label: 'Pacotes de Entrega ZIP',
    description: 'Geração de arquivos portáveis com REPORT.md e MANIFEST.json.',
  },
];

export function UsagePage() {
  const { switchPlan, refreshUser } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState<UsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [activationCode, setActivationCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadUsage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<UsageResponse>('/api/usage');
      setData(res);
    } catch (err) {
      notify('error', 'Erro ao carregar quotas', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const handlePlanChange = async (plan: PlanTier) => {
    setSwitching(true);
    try {
      await switchPlan(plan);
      await loadUsage();
      notify(
        'success',
        `Plano ${plan.toUpperCase()} ativado`,
        'Modo simulação local — sem cobrança real associada.',
      );
    } catch (err) {
      notify('error', 'Falha ao alterar plano', err instanceof Error ? err.message : undefined);
    } finally {
      setSwitching(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationCode.trim()) return;
    setRedeeming(true);
    setRedeemFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; plan: PlanTier; honestyNote: string }>(
        '/api/billing/redeem-code',
        { method: 'POST', body: { code: activationCode.trim() } },
      );
      setRedeemFeedback({ ok: true, text: `Plano ${res.plan.toUpperCase()} ativado. ${res.honestyNote}` });
      setActivationCode('');
      await refreshUser();
      await loadUsage();
      notify('success', 'Código validado (simulação local)', 'Plano atualizado.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Código inválido.';
      setRedeemFeedback({ ok: false, text: msg });
      notify('error', 'Código recusado', msg);
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            QUOTAS DIÁRIAS · PROTEÇÃO DE RECURSOS
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Consumo e Limites do Dia
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Registo diário por utilizador para evitar desperdício de recursos de IA e execução ({data?.dateKey ?? 'hoje'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsage()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-4 w-4" />
            Atualizar
          </button>

          {data ? (
            <button
              type="button"
              disabled={switching}
              onClick={() => void handlePlanChange(data.plan === 'free' ? 'pro' : 'free')}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {data.plan === 'free' ? 'Testar Plano Pro (Simulação)' : 'Voltar ao Plano Free'}
            </button>
          ) : null}
        </div>
      </div>

      {loading || !data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {METRIC_META.map((item) => {
            const used = data.usage[item.key];
            const limit = data.limits[item.key];
            const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
            const danger = pct >= 85;
            return (
              <div
                key={item.key}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.label}
                    </h2>
                  </div>
                  <span className="tabular-nums font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {used} / {limit}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.description}</p>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      danger ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="tabular-nums mt-2 text-right text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {pct}% utilizado no plano {data.plan.toUpperCase()}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Transparent quota rules banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 text-xs text-cyan-950 dark:border-[#00E5FF]/25 dark:bg-[#0F1A2E] dark:text-slate-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-[#00E5FF]" />
        <p>
          <strong>Regras transparentes de quota:</strong> o custo estimado é apresentado antes de
          ações pesadas. Repetir a mesma ação ou sofrer um build falhado <strong>não desconta quota</strong>.
          A exportação e o backup dos teus dados nunca são bloqueados por pagamento.
        </p>
      </div>

      {/* Pocketsflow external checkout + Activation Code */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
              POCKETSFLOW · CÓDIGO DE ATIVAÇÃO
            </p>
            <h2 className="mt-1 text-base font-bold">Ativar Plano Pro por Código</h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {POCKETSFLOW_HONESTY_COPY} (Nesta demonstração, códigos no formato{' '}
              <code className="font-mono">RAVO-PRO-XXXX</code> ativam localmente sem cobrança real.)
            </p>
          </div>
          <KeyRound className="h-5 w-5 text-cyan-700 dark:text-[#00E5FF]" />
        </div>

        <form onSubmit={(e) => void handleRedeemCode(e)} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={activationCode}
            onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
            placeholder="RAVO-PRO-2026"
            className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm uppercase outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
          />
          <button
            type="submit"
            disabled={redeeming || !activationCode.trim()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-cyan-700 px-5 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
          >
            {redeeming ? 'A validar...' : 'Validar Código'}
          </button>
        </form>

        {redeemFeedback ? (
          <p
            data-testid="redeem-feedback"
            className={`mt-3 text-xs font-medium ${
              redeemFeedback.ok
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {redeemFeedback.text}
          </p>
        ) : null}
      </section>

      {/* Complete Plans Matrix */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold">Comparação de Planos (Free · Pro · Team · Enterprise · Owner)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-[#0B1220]">
              <tr>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Preço</th>
                <th className="px-4 py-3">IA</th>
                <th className="px-4 py-3">Análises</th>
                <th className="px-4 py-3">Projetos</th>
                <th className="px-4 py-3">Exportação</th>
                <th className="px-4 py-3">Anúncios</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {TRANSPARENT_PLANS_MATRIX.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{p.name}</td>
                  <td className="px-4 py-3 font-mono">{p.priceLabel}</td>
                  <td className="px-4 py-3">{p.aiCallsLabel}</td>
                  <td className="px-4 py-3">{p.analysesLabel}</td>
                  <td className="px-4 py-3">{p.projectsLabel}</td>
                  <td className="px-4 py-3">{p.exportLabel}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{p.adsPolicy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Angola Store Reality & Ads eCPM Reference */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="text-sm font-bold">Realidade das Lojas em Angola</h2>
          <div className="mt-3 space-y-2.5">
            {ANGOLA_STORE_REALITY.map((item) => (
              <div
                key={item.platform}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.platform}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase ${
                      item.supportedInAngola
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-[#E6C26E]'
                    }`}
                  >
                    {item.supportedInAngola ? <CheckCircle2 className="h-3 w-3" /> : null}
                    {item.statusLabel}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="text-sm font-bold">Referência eCPM (Angola vs EUA) · Política Zero-Ads</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Estudo de referência: o conceito Rewarded Video (&quot;moeda de troca&quot;) não está ativo; Pro e Owner têm sempre zero anúncios.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase text-slate-500">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 pr-2">Formato</th>
                  <th className="py-2 pr-2">Angola</th>
                  <th className="py-2 pr-2">EUA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ECPM_COMPARISON_DATA.map((row) => (
                  <tr key={row.format}>
                    <td className="py-2 pr-2 font-semibold">{row.format}</td>
                    <td className="py-2 pr-2 font-mono">{row.angolaRangeUsd}</td>
                    <td className="py-2 pr-2 font-mono">{row.usaRangeUsd}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
