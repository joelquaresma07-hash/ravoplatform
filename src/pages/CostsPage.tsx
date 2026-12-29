import { useCallback, useEffect, useState } from 'react';
import { Cpu, DollarSign, HardDrive, Info, Landmark, Sparkles } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  ANGOLA_PAYOUT_PATHS,
  PAYOUT_METHOD_LABELS_PT,
  PAYOUT_STATUS_LABELS_PT,
  type PayoutMethod,
} from '../lib/ravo-payout-domain.ts';
import type { CostsResponse, PayoutRequestItem, PayoutsResponse } from '../types.ts';

export function CostsPage() {
  const { notify } = useToast();
  const [projectId, setProjectId] = useState('');
  const [data, setData] = useState<CostsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [payouts, setPayouts] = useState<PayoutRequestItem[]>([]);
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('50');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('airtm');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadCosts = useCallback(
    async (selectedProjectId: string) => {
      setLoading(true);
      try {
        const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : '';
        const res = await apiRequest<CostsResponse>(`/api/costs${qs}`);
        setData(res);
      } catch (err) {
        notify('error', 'Erro ao carregar custos', err instanceof Error ? err.message : undefined);
      } finally {
        setLoading(false);
      }
      try {
        const payRes = await apiRequest<PayoutsResponse>('/api/payouts');
        setPayouts(payRes.requests);
        setPayoutNote(payRes.honestyNote);
      } catch {
        // Keep payout preparation panel usable even if endpoint is temporarily unavailable
      }
    },
    [notify],
  );

  useEffect(() => {
    void loadCosts(projectId);
  }, [loadCosts, projectId]);

  const handlePreparePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(payoutAmount);
    setSubmittingPayout(true);
    try {
      const created = await apiRequest<PayoutRequestItem>('/api/payouts', {
        method: 'POST',
        body: { amountUSD: numericAmount, method: payoutMethod },
      });
      setPayouts((prev) => [created, ...prev]);
      notify(
        'success',
        'Pedido pendente registado (preparação)',
        `US$${created.amountUSD.toFixed(2)} via ${payoutMethod}.`,
      );
    } catch (err) {
      notify('error', 'Pedido rejeitado', err instanceof Error ? err.message : 'Valor inválido.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            RAVO COST CONTROL · TRANSPARÊNCIA
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Estimativa de Custos por Projeto
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Controlo transparente de chamadas de IA, segundos de execução e armazenamento.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
            Filtrar por projeto
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todos os projetos</option>
            {data?.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {data ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{data.disclaimer}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <DollarSign className="h-4 w-4 text-emerald-600" />
            Custo Estimado
          </div>
          <p className="tabular-nums font-display mt-2 text-2xl font-bold">
            ${(data?.summary.totalEstimatedUsd ?? 0).toFixed(4)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            Chamadas IA
          </div>
          <p className="tabular-nums font-display mt-2 text-2xl font-bold">
            {data?.summary.aiCalls ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Cpu className="h-4 w-4 text-emerald-600" />
            Tempo Execução
          </div>
          <p className="tabular-nums font-display mt-2 text-2xl font-bold">
            {data?.summary.execSeconds ?? 0}s
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <HardDrive className="h-4 w-4 text-emerald-600" />
            Armazenamento
          </div>
          <p className="tabular-nums font-display mt-2 text-2xl font-bold">
            {data?.summary.storageKb ?? 0} KB
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold">Histórico de Eventos de Consumo</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">A carregar eventos...</div>
        ) : !data || data.events.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Sem eventos de consumo registados para este filtro.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between gap-1 px-5 py-3 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {ev.label}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {ev.category} · {ev.units} unid. · {new Date(ev.createdAt).toLocaleString('pt-PT')}
                  </p>
                </div>
                <span className="tabular-nums font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  ${ev.estimatedUsd.toFixed(5)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Angola Payout Paths & Server-Side Preparation Form */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Landmark className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
            Preparar Levantamento (USD)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {payoutNote || 'Validação mínima de US$1.00 e máxima de US$10,000.00. Apenas preparação no servidor.'}
          </p>

          <form onSubmit={(e) => void handlePreparePayout(e)} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Valor (US$)
              </label>
              <input
                type="number"
                step="0.01"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Via de recebimento
              </label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium outline-none dark:border-slate-700 dark:bg-[#0B1220]"
              >
                {(Object.keys(PAYOUT_METHOD_LABELS_PT) as PayoutMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYOUT_METHOD_LABELS_PT[m]}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={submittingPayout}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
            >
              {submittingPayout ? 'A validar...' : 'Registar Pedido Pendente'}
            </button>
          </form>

          {payouts.length > 0 ? (
            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0B1220]">
              {payouts.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <div>
                    <p className="font-mono font-bold">US${r.amountUSD.toFixed(2)}</p>
                    <p className="text-[11px] text-slate-500">{r.method} · {PAYOUT_STATUS_LABELS_PT[r.status]}</p>
                  </div>
                  <span className="font-mono text-[10px] text-amber-700 dark:text-[#E6C26E]">
                    preparação
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="text-base font-bold">Caminhos de Recebimento em Angola & IVA 14%</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Referência operacional transparente para criadores e empresas de software em Angola.
          </p>
          <div className="mt-4 space-y-2.5">
            {ANGOLA_PAYOUT_PATHS.map((path) => (
              <div
                key={path.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{path.name}</span>
                  <span className="font-mono text-[10px] font-bold uppercase text-cyan-700 dark:text-[#00E5FF]">
                    {path.statusTag} · {path.fees}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{path.angolaFlow}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{path.ivaHandling}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
