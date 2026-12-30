import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Hammer,
  Package,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest, downloadProtectedFile } from '../../lib/api.ts';
import {
  ANGOLA_STORE_REALITY,
  BUILD_STATUS_LABELS_PT,
  EAS_JSON_TEMPLATE,
  type BuildPlatform,
  type BuildStatus,
} from '../../lib/ravo-build-domain.ts';
import {
  ENVIRONMENT_META,
  ENVIRONMENT_ORDER,
  EnvironmentIndicator,
  resolveEnvironment,
} from '../EnvironmentBadge.tsx';
import { AndroidApkSimulatorPanel } from '../AndroidApkSimulatorPanel.tsx';
import type {
  BuildRecord,
  DeliveryPackage,
  PreDeliveryAuditReport,
  ProjectEnvironment,
  ProjectTarget,
  StoreSubmissionCheckResponse,
} from '../../types.ts';

interface TabBuildsDeliveryProps {
  projectId: string;
  projectName: string;
  environment?: ProjectEnvironment;
  onChangeEnvironment?: (env: ProjectEnvironment) => void;
  refreshSignal: number;
  onFilesChanged: () => void;
  autoTriggerBuild?: boolean;
  onConsumeAutoBuild?: () => void;
}

export function TabBuildsDelivery({
  projectId,
  projectName,
  environment,
  onChangeEnvironment,
  refreshSignal,
  onFilesChanged,
  autoTriggerBuild,
  onConsumeAutoBuild,
}: TabBuildsDeliveryProps) {
  const { notify } = useToast();
  const activeEnv = resolveEnvironment(environment);
  const envMeta = ENVIRONMENT_META[activeEnv];
  const [detectedTarget, setDetectedTarget] = useState<ProjectTarget>('web');
  const [builds, setBuilds] = useState<BuildRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryPackage[]>([]);
  const [building, setBuilding] = useState(false);
  const [packaging, setPackaging] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [expandedBuildId, setExpandedBuildId] = useState<string | null>(null);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<PreDeliveryAuditReport | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [androidBusy, setAndroidBusy] = useState(false);
  const [storePlatform, setStorePlatform] = useState<BuildPlatform>('android');
  const [storeFormat, setStoreFormat] = useState<'aab' | 'apk' | 'ipa'>('apk');
  const [storeStatus, setStoreStatus] = useState<BuildStatus>('built');
  const [storeVersion, setStoreVersion] = useState('1.0.0');
  const [storeCheck, setStoreCheck] = useState<StoreSubmissionCheckResponse | null>(null);
  const [checkingStore, setCheckingStore] = useState(false);
  const [showEasJson, setShowEasJson] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [bData, dData] = await Promise.all([
        apiRequest<{ detectedTarget: ProjectTarget; builds: BuildRecord[] }>(
          `/api/projects/${projectId}/builds`,
        ),
        apiRequest<DeliveryPackage[]>(`/api/projects/${projectId}/deliveries`),
      ]);
      setDetectedTarget(bData.detectedTarget);
      setBuilds(bData.builds);
      setDeliveries(dData);
    } catch {
      // silent refresh
    }
  }, [projectId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshSignal]);

  const handleRunBuild = useCallback(async () => {
    setBuilding(true);
    try {
      const build = await apiRequest<BuildRecord>(`/api/projects/${projectId}/builds`, {
        method: 'POST',
      });
      setBuilds((prev) => [build, ...prev]);
      setExpandedBuildId(build.id);
      onFilesChanged();
      notify(
        build.status === 'success' ? 'success' : 'error',
        `Build ${build.version} (${build.status === 'success' ? 'Aprovado' : 'Falhou'})`,
        'Documentação automática (README, CHANGELOG, ARCHITECTURE) atualizada no workspace.',
      );
    } catch (err) {
      notify('error', 'Erro no build', err instanceof Error ? err.message : undefined);
    } finally {
      setBuilding(false);
    }
  }, [notify, onFilesChanged, projectId]);

  useEffect(() => {
    if (autoTriggerBuild) {
      onConsumeAutoBuild?.();
      void handleRunBuild();
    }
  }, [autoTriggerBuild, handleRunBuild, onConsumeAutoBuild]);

  const handleCreateDelivery = async () => {
    setPackaging(true);
    try {
      const pkg = await apiRequest<DeliveryPackage>(`/api/projects/${projectId}/deliveries`, {
        method: 'POST',
      });
      setDeliveries((prev) => [pkg, ...prev]);
      setExpandedReportId(pkg.id);
      onFilesChanged();
      notify(
        'success',
        `Pacote ${pkg.version} criado`,
        'Inclui código-fonte, documentação, REPORT.md e MANIFEST.json sem lock-in.',
      );
    } catch (err) {
      notify('error', 'Erro ao criar entrega', err instanceof Error ? err.message : undefined);
    } finally {
      setPackaging(false);
    }
  };

  const handleDownloadZip = async (pkg: DeliveryPackage) => {
    setDownloadingId(pkg.id);
    try {
      const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
      await downloadProtectedFile(
        `/api/projects/${projectId}/deliveries/${pkg.id}/zip`,
        `${slug}-${pkg.version}.zip`,
      );
      notify('success', 'ZIP portátil descarregado');
    } catch (err) {
      notify('error', 'Erro ao descarregar ZIP', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleBackupJson = async () => {
    try {
      const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
      await downloadProtectedFile(`/api/projects/${projectId}/backup`, `${slug}-backup.json`);
      notify('success', 'Backup JSON exportado');
    } catch (err) {
      notify('error', 'Erro ao exportar backup', err instanceof Error ? err.message : undefined);
    }
  };

  const handleMemoryPdf = async () => {
    try {
      const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
      await downloadProtectedFile(`/api/projects/${projectId}/memory/pdf`, `${slug}-memoria.pdf`);
      notify('success', 'Memória PDF descarregada');
    } catch (err) {
      notify('error', 'Erro ao gerar Memória PDF', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    try {
      const report = await apiRequest<PreDeliveryAuditReport>(`/api/projects/${projectId}/audit`, {
        method: 'POST',
      });
      setAuditReport(report);
      notify(
        report.overallStatus === 'aprovado' ? 'success' : 'warn',
        `Auditoria concluída (${report.score.passed}/${report.score.total})`,
        report.summary,
      );
    } catch (err) {
      notify('error', 'Erro na auditoria pré-entrega', err instanceof Error ? err.message : undefined);
    } finally {
      setAuditing(false);
    }
  };

  const handleSaveAndroidToWorkspace = async () => {
    setAndroidBusy(true);
    try {
      const res = await apiRequest<{ savedCount: number; note: string }>(
        `/api/projects/${projectId}/android-package`,
        { method: 'POST', body: { saveToWorkspace: true } },
      );
      onFilesChanged();
      notify('success', `Kit Android gravado (${res.savedCount} ficheiros)`, 'Inclui Capacitor + workflow GitHub Actions.');
    } catch (err) {
      notify('error', 'Erro ao gerar kit Android', err instanceof Error ? err.message : undefined);
    } finally {
      setAndroidBusy(false);
    }
  };

  const handleDownloadAndroidZip = async () => {
    setAndroidBusy(true);
    try {
      const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
      await downloadProtectedFile(
        `/api/projects/${projectId}/android-package/zip`,
        `${slug}-android-kit.zip`,
      );
      notify('success', 'ZIP Android (Capacitor + CI) descarregado');
    } catch (err) {
      notify('error', 'Erro ao descarregar ZIP Android', err instanceof Error ? err.message : undefined);
    } finally {
      setAndroidBusy(false);
    }
  };

  const handleValidateStore = async () => {
    setCheckingStore(true);
    try {
      const res = await apiRequest<StoreSubmissionCheckResponse>('/api/builds/validate-store', {
        method: 'POST',
        body: {
          platform: storePlatform,
          artifactFormat: storeFormat,
          version: storeVersion.trim() || '1.0.0',
          status: storeStatus,
        },
      });
      setStoreCheck(res);
    } catch (err) {
      notify('error', 'Erro na validação para loja', err instanceof Error ? err.message : undefined);
    } finally {
      setCheckingStore(false);
    }
  };

  const handleCopyEasJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(EAS_JSON_TEMPLATE, null, 2));
      notify('success', 'eas.json copiado');
    } catch {
      notify('warn', 'Não foi possível copiar automaticamente');
    }
  };

  const handleDownloadEasJson = () => {
    const blob = new Blob([JSON.stringify(EAS_JSON_TEMPLATE, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eas.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('success', 'eas.json descarregado');
  };

  return (
    <div className="space-y-5">
      {/* Environment Pipeline Strip (DEV -> TESTE -> PROD) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-t-2 border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#0F1A2E] ${envMeta.edgeClass}`}
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5">
            <EnvironmentIndicator environment={activeEnv} />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {envMeta.description}
            </span>
          </div>
          {activeEnv === 'producao' && (!auditReport || auditReport.overallStatus !== 'aprovado') ? (
            <p className="text-[11px] font-medium text-amber-700 dark:text-[#E6C26E]">
              Recomendação de rigor: execute a Auditoria Pré-Entrega abaixo antes de entregar a versão de Produção.
            </p>
          ) : null}
        </div>
        {onChangeEnvironment ? (
          <div className="inline-flex flex-wrap items-center gap-1.5">
            {ENVIRONMENT_ORDER.map((envId) => {
              const meta = ENVIRONMENT_META[envId];
              const isSelected = activeEnv === envId;
              return (
                <button
                  key={envId}
                  type="button"
                  onClick={() => onChangeEnvironment(envId)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                    isSelected
                      ? meta.activeButtonClass
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-300'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                  {meta.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div>
          <h2 className="text-base font-semibold">RAVO DEPLOY & AUTO DOC</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Target detetado: <strong className="uppercase">{detectedTarget}</strong> · Builds
            verificáveis, documentação estrutural e entrega portátil sem aprisionamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleBackupJson()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Archive className="h-3.5 w-3.5" />
            Backup JSON
          </button>

          <button
            type="button"
            onClick={() => void handleRunBuild()}
            disabled={building}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <Hammer className="h-3.5 w-3.5" />
            {building ? 'A compilar...' : 'Executar Build + Auto Doc'}
          </button>

          <button
            type="button"
            onClick={() => void handleMemoryPdf()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5" />
            Memória PDF
          </button>

          <button
            type="button"
            onClick={() => void handleCreateDelivery()}
            disabled={packaging}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Package className="h-3.5 w-3.5" />
            {packaging ? 'A empacotar...' : 'Gerar Pacote de Entrega'}
          </button>
        </div>
      </div>

      {/* Audit & Android Kit row */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Auditoria Pré-Entrega (Segredos + Zero-Ads)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Verifica chaves expostas, trackers/anúncios, XSS, viewport móvel e testes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRunAudit()}
              disabled={auditing}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {auditing ? 'A auditar...' : 'Executar Auditoria'}
            </button>
          </div>

          {auditReport ? (
            <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <span
                  className={
                    auditReport.overallStatus === 'aprovado'
                      ? 'font-bold text-emerald-700 dark:text-emerald-400'
                      : auditReport.overallStatus === 'bloqueado'
                        ? 'font-bold text-rose-700 dark:text-rose-400'
                        : 'font-bold text-amber-700 dark:text-amber-400'
                  }
                >
                  {auditReport.overallStatus === 'aprovado'
                    ? 'APROVADA PARA ENTREGA'
                    : auditReport.overallStatus === 'bloqueado'
                      ? 'BLOQUEADA (ITENS CRÍTICOS)'
                      : 'ATENÇÃO RECOMENDADA'}
                </span>
                <span className="tabular-nums font-mono font-bold">
                  {auditReport.score.passed}/{auditReport.score.total} OK
                </span>
              </div>
              <div className="space-y-1.5 pt-1">
                {auditReport.findings.map((f, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200/80 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{f.title}</span>
                      <span className={f.severity === 'critico' ? 'font-mono text-[10px] font-bold uppercase text-rose-600' : f.severity === 'aviso' ? 'font-mono text-[10px] font-bold uppercase text-amber-600' : 'font-mono text-[10px] font-bold uppercase text-emerald-600'}>
                        {f.severity}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{f.detail}</p>
                    {f.file ? <p className="font-mono text-[10px] text-slate-400">{f.file}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Smartphone className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Pacote Android (Capacitor + GitHub Actions)
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Gera <code className="font-mono">capacitor.config.json</code>, workflow CI para APK e guia de compilação. Nota honesta: a compilação binária real do APK decorre no GitHub Actions ou num PC com Android SDK.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={androidBusy}
              onClick={() => void handleSaveAndroidToWorkspace()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
            >
              Gravar no Workspace
            </button>
            <button
              type="button"
              disabled={androidBusy}
              onClick={() => void handleDownloadAndroidZip()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
            >
              <Download className="h-3.5 w-3.5" />
              Descarregar ZIP Android
            </button>
          </div>
        </section>
      </div>

      {/* Android APK Build Simulator & Package Diagnostics */}
      <AndroidApkSimulatorPanel projectId={projectId} projectName={projectName} />

      {/* Store Submission Readiness (.aab / .ipa) & EAS Config */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
              PRONTIDÃO PARA LOJAS · VALIDADOR + EAS.JSON
            </p>
            <h3 className="mt-1 text-sm font-semibold">
              Submissão Google Play (.aab) & Apple App Store (.ipa)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Garante que apenas builds concluídas no formato exigido avançam para submissão. Builds falhados não descontam quota.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowEasJson((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220]"
            >
              {showEasJson ? 'Ocultar eas.json' : 'Ver eas.json'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyEasJson()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar eas.json
            </button>
            <button
              type="button"
              onClick={handleDownloadEasJson}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
            >
              <Download className="h-3.5 w-3.5" />
              eas.json
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Plataforma alvo"
            value={storePlatform}
            onChange={(e) => {
              const p = e.target.value as BuildPlatform;
              setStorePlatform(p);
              if (p === 'ios') setStoreFormat('ipa');
              else if (storeFormat === 'ipa') setStoreFormat('apk');
            }}
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium outline-none dark:border-slate-700 dark:bg-[#0B1220]"
          >
            <option value="android">Android (Google Play)</option>
            <option value="ios">iOS (App Store)</option>
          </select>

          <select
            aria-label="Formato do artefato"
            value={storeFormat}
            onChange={(e) => setStoreFormat(e.target.value as 'aab' | 'apk' | 'ipa')}
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-medium outline-none dark:border-slate-700 dark:bg-[#0B1220]"
          >
            <option value="apk">.apk (teste local)</option>
            <option value="aab">.aab (Google Play)</option>
            <option value="ipa">.ipa (App Store)</option>
          </select>

          <select
            aria-label="Estado da build"
            value={storeStatus}
            onChange={(e) => setStoreStatus(e.target.value as BuildStatus)}
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium outline-none dark:border-slate-700 dark:bg-[#0B1220]"
          >
            {(Object.keys(BUILD_STATUS_LABELS_PT) as BuildStatus[]).map((st) => (
              <option key={st} value={st}>
                {BUILD_STATUS_LABELS_PT[st]}
              </option>
            ))}
          </select>

          <input
            type="text"
            aria-label="Versão da build"
            value={storeVersion}
            onChange={(e) => setStoreVersion(e.target.value)}
            placeholder="1.0.0"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none dark:border-slate-700 dark:bg-[#0B1220]"
          />

          <button
            type="button"
            disabled={checkingStore}
            onClick={() => void handleValidateStore()}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
          >
            {checkingStore ? 'A validar...' : 'Validar Submissão'}
          </button>
        </div>

        {storeCheck ? (
          <div
            data-testid="store-check-result"
            className={`mt-3 flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
              storeCheck.allowed
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200'
            }`}
          >
            {storeCheck.allowed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                {storeCheck.allowed ? 'ELEGÍVEL PARA SUBMISSÃO' : 'BLOQUEADO ANTES DO ENVIO'} · {storeCheck.storeName}
              </p>
              <p className="mt-0.5">{storeCheck.reason}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-3">
          {ANGOLA_STORE_REALITY.map((item) => (
            <div
              key={item.platform}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] dark:border-slate-800 dark:bg-[#0B1220]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.platform}
                </span>
                <span
                  className={
                    item.supportedInAngola
                      ? 'font-mono text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400'
                      : 'font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-[#E6C26E]'
                  }
                >
                  {item.statusLabel}
                </span>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">{item.note}</p>
            </div>
          ))}
        </div>

        {showEasJson ? (
          <pre className="mt-3 max-h-60 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-cyan-100">
            {JSON.stringify(EAS_JSON_TEMPLATE, null, 2)}
          </pre>
        ) : null}
      </section>

      {/* Two columns: Builds & Deliveries */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Builds history */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Histórico de Builds</h3>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Atualizar builds"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {builds.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
              Ainda não existem builds executados. Clique em “Executar Build + Auto Doc” para
              verificar o projeto e gerar README.md, CHANGELOG.md e ARCHITECTURE.md.
            </p>
          ) : (
            <div className="space-y-2.5">
              {builds.map((b) => {
                const ok = b.status === 'success';
                const expanded = expandedBuildId === b.id;
                return (
                  <div
                    key={b.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {ok ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-600" />
                        )}
                        <span className="text-xs font-bold">
                          {b.version} · {b.target.toUpperCase()}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {b.durationMs}ms · {new Date(b.createdAt).toLocaleString('pt-PT')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedBuildId(expanded ? null : b.id)}
                      className="mt-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {expanded ? 'Ocultar logs do build' : 'Ver logs do build'}
                    </button>

                    {expanded ? (
                      <pre className="mt-2 max-h-52 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                        {b.logs}
                      </pre>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Deliveries */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Pacotes de Entrega Portáteis (ZIP)</h3>
          </div>

          {deliveries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800">
              Gere um pacote de entrega para obter o ZIP portátil com todo o código-fonte,
              MANIFEST.json e REPORT.md honesto.
            </p>
          ) : (
            <div className="space-y-3">
              {deliveries.map((pkg) => {
                const showReport = expandedReportId === pkg.id;
                return (
                  <div
                    key={pkg.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Entrega {pkg.version} ({pkg.target.toUpperCase()})
                        </p>
                        <p className="text-xs text-slate-500">
                          {pkg.filesIncluded.length} ficheiros ·{' '}
                          {new Date(pkg.createdAt).toLocaleString('pt-PT')}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleDownloadZip(pkg)}
                        disabled={downloadingId === pkg.id}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === pkg.id ? 'A descarregar...' : 'Descarregar ZIP'}
                      </button>
                    </div>

                    {pkg.limitations.length > 0 ? (
                      <div className="mt-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5 text-[11px] text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                        <p className="font-semibold">Limitações declaradas (regra de rigor):</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {pkg.limitations.map((lim, idx) => (
                            <li key={idx}>{lim}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setExpandedReportId(showReport ? null : pkg.id)}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {showReport ? 'Ocultar REPORT.md' : 'Ler REPORT.md completo'}
                    </button>

                    {showReport ? (
                      <pre className="mt-2 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {pkg.reportMarkdown}
                      </pre>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
