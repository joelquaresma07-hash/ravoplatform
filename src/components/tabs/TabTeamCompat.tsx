import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  Compass,
  FileText,
  Palette,
  Send,
  ShieldCheck,
  Sparkles,
  TestTube2,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { CompatibilityReport, ProjectTarget } from '../../types.ts';

type TeamRole = 'arquiteto' | 'programador' | 'design' | 'qa' | 'seguranca' | 'documentacao';

interface TabTeamCompatProps {
  projectId: string;
  target: ProjectTarget;
}

const TEAM_ROLES: Array<{
  id: TeamRole;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'arquiteto', label: 'Arquiteto', hint: 'Estrutura, módulos e escalabilidade', icon: Compass },
  { id: 'programador', label: 'Programador', hint: 'Implementação, APIs e refactoring', icon: Code2 },
  { id: 'design', label: 'Design UI/UX', hint: 'Paridade Android e clareza visual', icon: Palette },
  { id: 'qa', label: 'QA & Testes', hint: 'Casos críticos, regressão e aceitação', icon: TestTube2 },
  { id: 'seguranca', label: 'Segurança', hint: 'RAVO SHIELD, segredos e validação', icon: ShieldCheck },
  { id: 'documentacao', label: 'Documentação', hint: 'Guias PT, README e entrega', icon: FileText },
];

export function TabTeamCompat({ projectId, target }: TabTeamCompatProps) {
  const { notify } = useToast();

  // RAVO TEAM
  const [selectedRole, setSelectedRole] = useState<TeamRole>('arquiteto');
  const [question, setQuestion] = useState('');
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamHistory, setTeamHistory] = useState<
    Array<{ id: string; role: TeamRole; question: string; reply: string }>
  >([]);

  // RAVO COMPATIBILITY
  const [compatLoading, setCompatLoading] = useState(false);
  const [report, setReport] = useState<CompatibilityReport | null>(null);

  const askTeam = async (e?: React.FormEvent, presetQuestion?: string) => {
    e?.preventDefault();
    const q = (presetQuestion ?? question).trim();
    if (q.length < 3) {
      notify('warn', 'Escreva uma pergunta com pelo menos 3 caracteres.');
      return;
    }
    setTeamLoading(true);
    try {
      const res = await apiRequest<{ role: TeamRole; reply: string }>(
        `/api/projects/${projectId}/team`,
        {
          method: 'POST',
          body: { role: selectedRole, question: q },
        },
      );
      setTeamHistory((prev) => [
        { id: `${Date.now()}`, role: res.role, question: q, reply: res.reply },
        ...prev,
      ]);
      if (!presetQuestion) setQuestion('');
    } catch (err) {
      notify('error', 'Erro ao consultar agente', err instanceof Error ? err.message : undefined);
    } finally {
      setTeamLoading(false);
    }
  };

  const runCompatibility = async (deepAi: boolean) => {
    setCompatLoading(true);
    try {
      const res = await apiRequest<CompatibilityReport>(
        `/api/projects/${projectId}/compatibility`,
        {
          method: 'POST',
          body: { deepAi },
        },
      );
      setReport(res);
      notify(
        res.overallReady ? 'success' : 'warn',
        'Auditoria RAVO COMPATIBILITY concluída',
        res.summary,
      );
    } catch (err) {
      notify('error', 'Erro na auditoria', err instanceof Error ? err.message : undefined);
    } finally {
      setCompatLoading(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* RAVO TEAM */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">RAVO TEAM — Agentes Especializados</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Consulte especialistas técnicos sobre os ficheiros reais deste workspace em português.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TEAM_ROLES.map((r) => {
            const Icon = r.icon;
            const active = selectedRole === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRole(r.id)}
                className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span className="mt-1.5 text-xs font-semibold">{r.label}</span>
                <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {r.hint}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            'Quais os principais riscos técnicos deste código?',
            'Como melhorar a experiência em ecrãs Android?',
            'Que testes faltam para garantir qualidade?',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setQuestion(preset);
                void askTeam(undefined, preset);
              }}
              className="min-h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {preset}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void askTeam(e)} className="space-y-2.5">
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Pergunte ao agente de ${TEAM_ROLES.find((r) => r.id === selectedRole)?.label ?? selectedRole}...`}
            className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={teamLoading || question.trim().length < 3}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {teamLoading ? 'A consultar agente...' : 'Consultar Especialista'}
          </button>
        </form>

        <div className="space-y-3">
          {teamHistory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
              Escolha um especialista acima e faça uma pergunta para obter recomendações diretas.
            </p>
          ) : (
            teamHistory.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span>Agente: {TEAM_ROLES.find((r) => r.id === item.role)?.label}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pergunta: {item.question}
                </p>
                <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {item.reply}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* RAVO COMPATIBILITY */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold">RAVO COMPATIBILITY</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Target atual: <strong className="uppercase">{target}</strong> · Verifica Android,
            português, testes, portabilidade e exposição de segredos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void runCompatibility(false)}
            disabled={compatLoading}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            {compatLoading ? 'A verificar...' : 'Auditoria Estática'}
          </button>

          <button
            type="button"
            onClick={() => void runCompatibility(true)}
            disabled={compatLoading}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {compatLoading ? 'A auditar...' : 'Auditoria IA Gemini'}
          </button>
        </div>

        {report ? (
          <div className="space-y-3">
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                report.overallReady
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>{report.overallReady ? 'Pronto para entrega' : 'Requer atenção'}</span>
                <span className="uppercase">{report.mode}</span>
              </div>
              <p className="mt-1 leading-relaxed">{report.summary}</p>
            </div>

            <div className="space-y-2">
              {report.checks.map((c, idx) => {
                const Icon =
                  c.status === 'aprovado'
                    ? CheckCircle2
                    : c.status === 'falha'
                      ? XCircle
                      : AlertTriangle;
                const color =
                  c.status === 'aprovado'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : c.status === 'falha'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400';

                return (
                  <div
                    key={`${c.area}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {c.area}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase ${color}`}>
                        <Icon className="h-3.5 w-3.5" />
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{c.detail}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Recomendação: {c.recommendation}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
            Execute uma auditoria para validar a compatibilidade Android, testes, idioma português e
            segurança antes de gerar o pacote final.
          </div>
        )}
      </section>
    </div>
  );
}
