import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  History,
  Info,
  Play,
  ShieldAlert,
  Smartphone,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { getLocalFileBlob } from '../lib/localBlobStore.ts';
import { buildZipBlob, triggerBlobDownload, type ZipEntryInput } from '../lib/clientZip.ts';
import { triggerTextDownload, type LocalFileRecord } from '../lib/localWorkspace.ts';
import {
  buildAndroidGuideMarkdown,
  buildNetworkSecurityXml,
} from '../lib/templateStarterFiles.ts';
import {
  ANDROID_PERMISSIONS,
  buildAndroidWorkflowYaml,
  buildCapacitorConfigJson,
  clearApkSimulationHistory,
  defaultPackageId,
  diagnosticReportToMarkdown,
  loadApkSimulationHistory,
  runApkDiagnosticSimulation,
  saveApkSimulationReport,
  type AndroidPermissionKey,
  type ApkBuildProfile,
  type ApkDiagnosticReport,
  type ApkFileSample,
  type DiagnosticStatus,
} from '../lib/androidDiagnostics.ts';

interface AndroidApkSimulatorPanelProps {
  projectId: string;
  projectName: string;
  files?: ApkFileSample[];
  localFiles?: LocalFileRecord[];
}

function safeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'projeto-ravo'
  );
}

const GOOGLE_PLAY_CHECKLIST: Array<{ id: string; label: string }> = [
  { id: 'icon', label: 'Ícone da app em 512×512 PNG sem transparência indevida' },
  { id: 'screenshots', label: 'Pelo menos 2 capturas de ecrã de telemóvel' },
  { id: 'privacy', label: 'URL pública de Política de Privacidade' },
  { id: 'rating', label: 'Questionário de classificação etária preenchido' },
  { id: 'keystore', label: 'Keystore de assinatura de release guardada em segurança' },
  { id: 'aab', label: 'Pacote final compilado em formato .aab (Android App Bundle)' },
  { id: 'testing', label: 'Teste interno ou fechado concluído num telemóvel real' },
  { id: 'console', label: 'Conta Google Play Console ativa e verificada' },
];

function loadPlayChecklist(projectId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`ravo_play_checklist_v1:${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function AndroidApkSimulatorPanel({
  projectId,
  projectName,
  files = [],
  localFiles = [],
}: AndroidApkSimulatorPanelProps) {
  const { notify } = useToast();
  const timerRef = useRef<number | null>(null);

  const [packageId, setPackageId] = useState(() => defaultPackageId(projectName));
  const [versionName, setVersionName] = useState('1.0.0');
  const [versionCode, setVersionCode] = useState('1');
  const [minSdk, setMinSdk] = useState(24);
  const [targetSdk, setTargetSdk] = useState(35);
  const [profile, setProfile] = useState<ApkBuildProfile>('debug');
  const [minifyEnabled, setMinifyEnabled] = useState(true);
  const [blockCleartext, setBlockCleartext] = useState(true);
  const [offlinePwa, setOfflinePwa] = useState(true);
  const [permissions, setPermissions] = useState<AndroidPermissionKey[]>([
    'INTERNET',
    'ACCESS_NETWORK_STATE',
  ]);

  const [running, setRunning] = useState(false);
  const [visibleSteps, setVisibleSteps] = useState<number>(0);
  const [activeReport, setActiveReport] = useState<ApkDiagnosticReport | null>(null);
  const [history, setHistory] = useState<ApkDiagnosticReport[]>(() =>
    loadApkSimulationHistory(projectId),
  );
  const [checkFilter, setCheckFilter] = useState<'all' | DiagnosticStatus>('all');
  const [showConsole, setShowConsole] = useState(true);
  const [copiedCap, setCopiedCap] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [playDone, setPlayDone] = useState<string[]>(() => loadPlayChecklist(projectId));

  useEffect(() => {
    setPackageId(defaultPackageId(projectName));
  }, [projectId, projectName]);

  useEffect(() => {
    const saved = loadApkSimulationHistory(projectId);
    setHistory(saved);
    setPlayDone(loadPlayChecklist(projectId));
    if (saved.length > 0) {
      setActiveReport(saved[0]);
      setVisibleSteps(saved[0].steps.length);
    } else {
      setActiveReport(null);
      setVisibleSteps(0);
    }
  }, [projectId]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const togglePermission = (perm: AndroidPermissionKey) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((item) => item !== perm) : [...prev, perm],
    );
  };

  const togglePlayItem = (id: string) => {
    setPlayDone((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(`ravo_play_checklist_v1:${projectId}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const simulateCommonFailure = (kind: 'bad-id' | 'old-sdk' | 'cleartext' | 'legacy-storage') => {
    if (kind === 'bad-id') setPackageId('Minha App Inválida');
    if (kind === 'old-sdk') setTargetSdk(33);
    if (kind === 'cleartext') setBlockCleartext(false);
    if (kind === 'legacy-storage') {
      setTargetSdk(35);
      setPermissions((prev) =>
        prev.includes('READ_EXTERNAL_STORAGE') ? prev : [...prev, 'READ_EXTERNAL_STORAGE'],
      );
    }
    notify('info', 'Cenário de falha aplicado', 'Toca em "Simular Compilação APK" para ver o diagnóstico.');
  };

  const handleRunSimulation = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const parsedCode = Number.parseInt(versionCode, 10);
    const report = runApkDiagnosticSimulation({
      projectName,
      packageId,
      versionName,
      versionCode: Number.isNaN(parsedCode) ? 0 : parsedCode,
      minSdk,
      targetSdk,
      profile,
      minifyEnabled,
      blockCleartext,
      offlinePwa,
      permissions,
      files,
    });

    setRunning(true);
    setActiveReport(report);
    setVisibleSteps(1);
    setCheckFilter('all');

    let stepIndex = 1;
    const totalSteps = report.steps.length;

    timerRef.current = window.setInterval(() => {
      stepIndex += 1;
      if (stepIndex >= totalSteps) {
        setVisibleSteps(totalSteps);
        setRunning(false);
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const nextHistory = saveApkSimulationReport(projectId, report);
        setHistory(nextHistory);
        notify(
          report.overallStatus === 'pronto'
            ? 'success'
            : report.overallStatus === 'atencao'
              ? 'warn'
              : 'error',
          `Simulação concluída (${report.score.passed}/${report.score.total} OK)`,
          report.readinessLabel,
        );
      } else {
        setVisibleSteps(stepIndex);
      }
    }, 280);
  };

  const handleExportMarkdown = () => {
    if (!activeReport) return;
    triggerTextDownload(
      `${safeFileSlug(projectName)}-diagnostico-apk.md`,
      diagnosticReportToMarkdown(activeReport),
      'text/markdown;charset=utf-8',
    );
    notify('success', 'Relatório de diagnóstico (.md) descarregado');
  };

  const handleExportJson = () => {
    if (!activeReport) return;
    triggerTextDownload(
      `${safeFileSlug(projectName)}-diagnostico-apk.json`,
      JSON.stringify(activeReport, null, 2),
      'application/json;charset=utf-8',
    );
    notify('success', 'Relatório de diagnóstico (.json) descarregado');
  };

  const handleCopyCapacitor = async () => {
    const parsedCode = Number.parseInt(versionCode, 10);
    const json = buildCapacitorConfigJson({
      projectName,
      packageId,
      versionName,
      versionCode: Number.isNaN(parsedCode) ? 1 : parsedCode,
      minSdk,
      targetSdk,
      profile,
      minifyEnabled,
      blockCleartext,
      offlinePwa,
      permissions,
      files,
    });
    try {
      await navigator.clipboard.writeText(json);
      setCopiedCap(true);
      notify('success', 'capacitor.config.json copiado');
      window.setTimeout(() => setCopiedCap(false), 1600);
    } catch {
      notify('warn', 'Não foi possível copiar automaticamente');
    }
  };

  const handleDownloadWorkflow = () => {
    const parsedCode = Number.parseInt(versionCode, 10);
    const yaml = buildAndroidWorkflowYaml({
      projectName,
      packageId,
      versionName,
      versionCode: Number.isNaN(parsedCode) ? 1 : parsedCode,
      minSdk,
      targetSdk,
      profile,
      minifyEnabled,
      blockCleartext,
      offlinePwa,
      permissions,
      files,
    });
    triggerTextDownload('android-apk.yml', yaml, 'text/yaml;charset=utf-8');
    notify('success', 'Workflow GitHub Actions descarregado', 'Coloca em .github/workflows/android-apk.yml');
  };

  const handleDownloadAndroidZip = async () => {
    setExportingZip(true);
    try {
      const parsedCode = Number.parseInt(versionCode, 10);
      const input = {
        projectName,
        packageId,
        versionName,
        versionCode: Number.isNaN(parsedCode) ? 1 : parsedCode,
        minSdk,
        targetSdk,
        profile,
        minifyEnabled,
        blockCleartext,
        offlinePwa,
        permissions,
        files,
      };
      const entries: ZipEntryInput[] = [];

      // Include real project files (exact original bytes from IndexedDB when available)
      for (const rec of localFiles) {
        const lower = rec.name.toLowerCase();
        if (lower === 'capacitor.config.json' || lower === 'android-apk.yml') {
          continue; // replaced by freshly configured versions below
        }
        if (rec.hasBlob) {
          const blob = await getLocalFileBlob(rec.id);
          if (blob) {
            entries.push({ path: rec.name, data: new Uint8Array(await blob.arrayBuffer()) });
            continue;
          }
        }
        if (rec.extractedText) {
          entries.push({ path: rec.name, data: rec.extractedText });
        }
      }

      entries.push(
        { path: 'capacitor.config.json', data: buildCapacitorConfigJson(input) },
        { path: 'android/network_security_config.xml', data: buildNetworkSecurityXml() },
        { path: '.github/workflows/android-apk.yml', data: buildAndroidWorkflowYaml(input) },
        { path: 'ANDROID_BUILD_GUIDE.md', data: buildAndroidGuideMarkdown(projectName, packageId.trim() || defaultPackageId(projectName)) },
      );

      if (activeReport) {
        entries.push({ path: 'DIAGNOSTICO_APK.md', data: diagnosticReportToMarkdown(activeReport) });
      }

      const zipBlob = buildZipBlob(entries);
      triggerBlobDownload(`${safeFileSlug(projectName)}-android-kit.zip`, zipBlob);
      notify(
        'success',
        'Kit Android (.zip) descarregado',
        `${entries.length} ficheiro(s) incluído(s) com config Capacitor e workflow GitHub Actions.`,
      );
    } catch (err) {
      notify(
        'error',
        'Erro ao gerar Kit Android (.zip)',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setExportingZip(false);
    }
  };

  const handleClearHistory = () => {
    clearApkSimulationHistory(projectId);
    setHistory([]);
    notify('info', 'Histórico de simulações limpo');
  };

  const displayedSteps = activeReport ? activeReport.steps.slice(0, visibleSteps) : [];
  const progressPct =
    activeReport && activeReport.steps.length > 0
      ? Math.round((visibleSteps / activeReport.steps.length) * 100)
      : 0;

  const filteredChecks = activeReport
    ? activeReport.checks.filter((c) => checkFilter === 'all' || c.status === checkFilter)
    : [];

  return (
    <div className="space-y-5">
      {/* Intro & Honest Engineering Banner */}
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-[#0F1A2E] to-[#0B1220] p-5 text-white">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00E5FF]">
              <Smartphone className="h-3.5 w-3.5" />
              Engenharia Mobile · Simulador APK & Diagnóstico
            </p>
            <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">
              Simulador de Compilação APK Android
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Valida identidade do pacote, SDKs, segurança HTTPS, permissões, peso estimado e simula cada etapa Capacitor/Gradle em segundos antes de enviar para compilação real.
            </p>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleRunSimulation}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-5 text-sm font-bold text-[#0B1220] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            <Play className="h-4 w-4 fill-current" />
            {running ? 'A simular...' : 'Simular Compilação APK'}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-100">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6C26E]" />
          <span>
            <strong>Transparência técnica:</strong> esta simulação executa verificações reais no navegador sobre as definições e ficheiros ({files.length} anexado(s)). O binário <code className="font-mono">.apk</code>/<code className="font-mono">.aab</code> real é compilado no GitHub Actions ou no Android Studio.
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-300">Testar falha comum:</span>
          {(
            [
              { id: 'bad-id', label: 'Package ID inválido' },
              { id: 'old-sdk', label: 'SDK antigo (33)' },
              { id: 'cleartext', label: 'HTTP aberto' },
              { id: 'legacy-storage', label: 'Permissão obsoleta' },
            ] as const
          ).map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => simulateCommonFailure(sc.id)}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-400/50 hover:text-[#E6C26E]"
            >
              {sc.label}
            </button>
          ))}
        </div>
      </section>

      {/* Configuration Grid */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Parâmetros do Pacote Android
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyCapacitor()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
            >
              {copiedCap ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              Copiar capacitor.config
            </button>
            <button
              type="button"
              onClick={handleDownloadWorkflow}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-50 px-3 text-xs font-bold text-cyan-900 hover:bg-cyan-100 dark:border-[#00E5FF]/40 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF]"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Workflow CI (.yml)
            </button>
            <button
              type="button"
              disabled={exportingZip}
              onClick={() => void handleDownloadAndroidZip()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-700 px-3.5 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-60 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
            >
              <Archive className="h-3.5 w-3.5" />
              {exportingZip ? 'A empacotar...' : 'Kit Android (.zip)'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Package ID (reverse-DNS)
            </span>
            <input
              type="text"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              placeholder="pt.ravostudio.app"
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#00E5FF]"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Versão (versionName)
            </span>
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="1.0.0"
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Código (versionCode)
            </span>
            <input
              type="number"
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Perfil de compilação
            </span>
            <select
              value={profile}
              onChange={(e) => setProfile(e.target.value as ApkBuildProfile)}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-[#0B1220] dark:text-white"
            >
              <option value="debug">Debug APK (teste direto)</option>
              <option value="release">Release APK (assinatura externa)</option>
              <option value="aab">Google Play AAB (loja oficial)</option>
            </select>
          </label>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              minSdk
            </span>
            <select
              value={minSdk}
              onChange={(e) => setMinSdk(Number(e.target.value))}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none dark:border-slate-700 dark:bg-[#0B1220]"
            >
              <option value={24}>API 24 (Android 7.0)</option>
              <option value={26}>API 26 (Android 8.0)</option>
              <option value={28}>API 28 (Android 9.0)</option>
              <option value={30}>API 30 (Android 11)</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              targetSdk
            </span>
            <select
              value={targetSdk}
              onChange={(e) => setTargetSdk(Number(e.target.value))}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none dark:border-slate-700 dark:bg-[#0B1220]"
            >
              <option value={33}>API 33 (Android 13)</option>
              <option value={34}>API 34 (Android 14)</option>
              <option value={35}>API 35 (Android 15)</option>
            </select>
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-[#0B1220]">
            <input
              type="checkbox"
              checked={minifyEnabled}
              onChange={(e) => setMinifyEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#00E5FF]"
            />
            <span>Minificação R8</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-[#0B1220]">
            <input
              type="checkbox"
              checked={blockCleartext}
              onChange={(e) => setBlockCleartext(e.target.checked)}
              className="h-4 w-4 accent-[#00E5FF]"
            />
            <span>Bloquear HTTP (HTTPS)</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-[#0B1220]">
            <input
              type="checkbox"
              checked={offlinePwa}
              onChange={(e) => setOfflinePwa(e.target.checked)}
              className="h-4 w-4 accent-[#00E5FF]"
            />
            <span>Cache Offline / PWA</span>
          </label>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Permissões declaradas no AndroidManifest
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {ANDROID_PERMISSIONS.map((perm) => {
              const checked = permissions.includes(perm.key);
              return (
                <label
                  key={perm.key}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs transition ${
                    checked
                      ? 'border-cyan-500/50 bg-cyan-50/70 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/10'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1220]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePermission(perm.key)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[#00E5FF]"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {perm.label}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {perm.key}
                      {perm.sensitive ? ' · sensível' : ''}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Simulation Pipeline & Diagnostic Report */}
      {activeReport ? (
        <div className="space-y-5">
          {/* Pipeline Progress */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pipeline Simulada Gradle / Capacitor
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {running
                    ? `A executar etapa ${visibleSteps} de ${activeReport.steps.length}...`
                    : `Concluída em ${(activeReport.totalDurationMs / 1000).toFixed(1)}s · ${new Date(activeReport.createdAt).toLocaleString('pt-PT')}`}
                </p>
              </div>
              <span className="tabular-nums font-mono text-xs font-bold text-cyan-700 dark:text-[#00E5FF]">
                {progressPct}%
              </span>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  activeReport.overallStatus === 'bloqueado' && !running
                    ? 'bg-rose-500'
                    : activeReport.overallStatus === 'atencao' && !running
                      ? 'bg-[#E6C26E]'
                      : 'bg-[#00E5FF]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-4 space-y-2">
              {displayedSteps.map((step) => (
                <div
                  key={step.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {step.status === 'ok' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : step.status === 'aviso' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    ) : step.status === 'erro' ? (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {step.label}
                    </span>
                  </div>
                  <span className="tabular-nums font-mono text-[11px] text-slate-500">
                    {step.status === 'skipped' ? 'ignorada' : `${step.durationMs}ms`}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Diagnostic Report Summary & Breakdown */}
          {!running ? (
            <>
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                        activeReport.overallStatus === 'pronto'
                          ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : activeReport.overallStatus === 'atencao'
                            ? 'border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-[#E6C26E]'
                            : 'border-rose-500/40 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}
                    >
                      {activeReport.readinessLabel}
                    </span>
                    <h3 className="font-display pt-1 text-lg font-bold text-slate-900 dark:text-white">
                      Relatório de Diagnóstico · ~{activeReport.estimatedSizeMb} MB
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {activeReport.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 text-xs font-bold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Exportar (.md)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar (.json)
                    </button>
                  </div>
                </div>

                {/* KPI Strip */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1220]">
                    <p className="tabular-nums font-display text-xl font-bold text-emerald-600 dark:text-emerald-400">
                      {activeReport.score.passed}/{activeReport.score.total}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Verificações OK</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1220]">
                    <p className="tabular-nums font-display text-xl font-bold text-amber-600 dark:text-[#E6C26E]">
                      {activeReport.score.warnings}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Avisos</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1220]">
                    <p className="tabular-nums font-display text-xl font-bold text-rose-600 dark:text-rose-400">
                      {activeReport.score.errors}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Erros bloqueantes</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1220]">
                    <p className="tabular-nums font-display text-xl font-bold text-cyan-700 dark:text-[#00E5FF]">
                      {activeReport.estimatedSizeMb} MB
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Tamanho estimado</p>
                  </div>
                </div>

                {/* Package size stacked bar */}
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Distribuição estimada do pacote ({activeReport.input.profile.toUpperCase()})
                  </p>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    {activeReport.breakdown.map((item) => {
                      const pct = Math.max(4, Math.round((item.mb / activeReport.estimatedSizeMb) * 100));
                      return (
                        <div
                          key={item.label}
                          className={`${item.colorClass} h-full`}
                          style={{ width: `${pct}%` }}
                          title={`${item.label}: ${item.mb} MB`}
                        />
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                    {activeReport.breakdown.map((item) => (
                      <div key={item.label} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.colorClass}`} />
                        <span className="truncate">{item.label}</span>
                        <span className="tabular-nums ml-auto font-mono font-bold">{item.mb}M</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Diagnostic checks with filter */}
                <div className="mt-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Itens de Diagnóstico
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: `Todos (${activeReport.checks.length})` },
                          { id: 'erro', label: `Erros (${activeReport.score.errors})` },
                          { id: 'aviso', label: `Avisos (${activeReport.score.warnings})` },
                          { id: 'ok', label: `OK (${activeReport.score.passed})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setCheckFilter(f.id)}
                          className={`min-h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                            checkFilter === f.id
                              ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]'
                              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {filteredChecks.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                        Nenhum item nesta categoria.
                      </p>
                    ) : (
                      filteredChecks.map((check) => (
                        <div
                          key={check.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {check.status === 'ok' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                              ) : check.status === 'aviso' ? (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                              ) : (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                              )}
                              <span className="font-bold text-slate-900 dark:text-white">
                                {check.title}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              {check.category}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-700 dark:text-slate-300">{check.detail}</p>
                          <p className="mt-1 text-[11px] text-cyan-800 dark:text-[#00E5FF]">
                            <strong>Recomendação:</strong> {check.recommendation}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Console output toggle */}
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => setShowConsole((v) => !v)}
                    className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline dark:text-[#00E5FF]"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    {showConsole ? 'Ocultar console simulado' : 'Mostrar console simulado'}
                  </button>
                  {showConsole ? (
                    <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-cyan-100">
                      {activeReport.consoleLog}
                    </pre>
                  ) : null}
                </div>
              </section>

              {/* Simulation History */}
              {history.length > 0 ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <History className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
                      Histórico de Relatórios ({history.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Limpar
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {history.map((item) => {
                      const selected = item.id === activeReport.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveReport(item);
                            setVisibleSteps(item.steps.length);
                          }}
                          className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-left text-xs transition ${
                            selected
                              ? 'border-cyan-600 bg-cyan-50/70 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/12'
                              : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1220]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {item.overallStatus === 'pronto' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                            ) : item.overallStatus === 'atencao' ? (
                              <AlertTriangle className="h-4 w-4 text-amber-500" />
                            ) : (
                              <XCircle className="h-4 w-4 text-rose-500" />
                            )}
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {item.input.versionName} ({item.input.profile.toUpperCase()})
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              · ~{item.estimatedSizeMb} MB
                            </span>
                          </div>
                          <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                            {item.score.passed}/{item.score.total} OK · {new Date(item.createdAt).toLocaleString('pt-PT')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {/* Google Play Publication Checklist */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Checklist de Publicação — Google Play
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Marca o que já preparaste para não falhar nenhum passo antes de submeter.
            </p>
          </div>
          <span className="tabular-nums font-mono text-xs font-bold text-cyan-700 dark:text-[#00E5FF]">
            {playDone.length}/{GOOGLE_PLAY_CHECKLIST.length} prontos
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.round((playDone.length / GOOGLE_PLAY_CHECKLIST.length) * 100)}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {GOOGLE_PLAY_CHECKLIST.map((item) => {
            const done = playDone.includes(item.id);
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1220]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => togglePlayItem(item.id)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className={done ? 'line-through opacity-75' : 'text-slate-800 dark:text-slate-200'}>
                  {item.label}
                </span>
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
