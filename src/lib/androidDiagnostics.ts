export type ApkBuildProfile = 'debug' | 'release' | 'aab';

export type DiagnosticStatus = 'ok' | 'aviso' | 'erro';

export type AndroidPermissionKey =
  | 'INTERNET'
  | 'ACCESS_NETWORK_STATE'
  | 'VIBRATE'
  | 'POST_NOTIFICATIONS'
  | 'CAMERA'
  | 'ACCESS_FINE_LOCATION'
  | 'READ_EXTERNAL_STORAGE';

export interface PermissionMeta {
  key: AndroidPermissionKey;
  label: string;
  sensitive: boolean;
  note: string;
}

export const ANDROID_PERMISSIONS: PermissionMeta[] = [
  {
    key: 'INTERNET',
    label: 'Acesso à Internet',
    sensitive: false,
    note: 'Necessária para carregar APIs, recursos remotos ou sincronização.',
  },
  {
    key: 'ACCESS_NETWORK_STATE',
    label: 'Estado da Ligação',
    sensitive: false,
    note: 'Permite detetar se o telemóvel está online ou offline.',
  },
  {
    key: 'VIBRATE',
    label: 'Vibração / Háptico',
    sensitive: false,
    note: 'Feedback tátil opcional para botões e alertas.',
  },
  {
    key: 'POST_NOTIFICATIONS',
    label: 'Notificações (Android 13+)',
    sensitive: true,
    note: 'Requer pedido em tempo de execução no Android 13 ou superior.',
  },
  {
    key: 'CAMERA',
    label: 'Câmara',
    sensitive: true,
    note: 'Permissão sensível: exige justificação clara e política de privacidade.',
  },
  {
    key: 'ACCESS_FINE_LOCATION',
    label: 'Localização Precisa (GPS)',
    sensitive: true,
    note: 'Permissão sensível: auditada com rigor pela Google Play.',
  },
  {
    key: 'READ_EXTERNAL_STORAGE',
    label: 'Armazenamento Externo',
    sensitive: true,
    note: 'Em Android 13+, prefira o seletor nativo de ficheiros / Photo Picker.',
  },
];

export interface ApkFileSample {
  name: string;
  sizeBytes?: number;
}

export interface ApkSimulationInput {
  projectName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  profile: ApkBuildProfile;
  minifyEnabled: boolean;
  blockCleartext: boolean;
  offlinePwa: boolean;
  permissions: AndroidPermissionKey[];
  files: ApkFileSample[];
}

export interface DiagnosticCheck {
  id: string;
  category: 'Identidade' | 'SDK & Loja' | 'Segurança' | 'Permissões' | 'Pacote & Assets';
  title: string;
  status: DiagnosticStatus;
  detail: string;
  recommendation: string;
}

export interface ApkBuildStep {
  id: string;
  label: string;
  command: string;
  status: 'ok' | 'aviso' | 'erro' | 'skipped';
  durationMs: number;
  logLines: string[];
}

export interface SizeBreakdownItem {
  label: string;
  mb: number;
  colorClass: string;
}

export interface ApkDiagnosticReport {
  id: string;
  createdAt: string;
  input: ApkSimulationInput;
  overallStatus: 'pronto' | 'atencao' | 'bloqueado';
  readinessLabel: string;
  summary: string;
  score: {
    passed: number;
    warnings: number;
    errors: number;
    total: number;
  };
  estimatedSizeMb: number;
  breakdown: SizeBreakdownItem[];
  checks: DiagnosticCheck[];
  steps: ApkBuildStep[];
  totalDurationMs: number;
  consoleLog: string;
}

const HISTORY_PREFIX = 'ravo_apk_sim_history_v1:';
const MAX_HISTORY = 10;

export function defaultPackageId(projectName: string): string {
  const slug =
    projectName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'ravoapp';
  return `pt.ravostudio.${slug}`;
}

export function buildCapacitorConfigJson(input: ApkSimulationInput): string {
  return JSON.stringify(
    {
      appId: input.packageId.trim() || defaultPackageId(input.projectName),
      appName: input.projectName.trim() || 'App RAVO',
      webDir: 'dist',
      backgroundColor: '#0B1220',
      server: {
        androidScheme: input.blockCleartext ? 'https' : 'http',
        cleartext: !input.blockCleartext,
      },
      android: {
        allowMixedContent: !input.blockCleartext,
        backgroundColor: '#0B1220',
        captureInput: true,
        webContentsDebuggingEnabled: input.profile === 'debug',
      },
      plugins: {
        StatusBar: {
          overlaysWebView: false,
          style: 'DARK',
          backgroundColor: '#0B1220',
        },
        SplashScreen: {
          launchShowDuration: 1200,
          backgroundColor: '#0B1220',
          showSpinner: false,
        },
      },
    },
    null,
    2,
  );
}

export function buildAndroidWorkflowYaml(input: ApkSimulationInput): string {
  const slug =
    input.projectName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ravo-app';

  const gradleTask = input.profile === 'aab' ? 'bundleRelease' : input.profile === 'release' ? 'assembleRelease' : 'assembleDebug';
  const artifactPath =
    input.profile === 'aab'
      ? 'android/app/build/outputs/bundle/release/app-release.aab'
      : input.profile === 'release'
        ? 'android/app/build/outputs/apk/release/app-release-unsigned.apk'
        : 'android/app/build/outputs/apk/debug/app-debug.apk';

  return `name: Build Android (${input.profile.toUpperCase()})

on:
  workflow_dispatch:
  push:
    branches: [main]

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Build Web Assets
        run: |
          if [ -f package.json ]; then
            npm ci || npm install
            npm run build || true
          fi
          mkdir -p dist
          if [ -f index.html ] && [ ! -f dist/index.html ]; then cp index.html dist/index.html; fi

      - name: Sync Capacitor Android
        run: |
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
          [ -d android ] || npx cap add android
          npx cap sync android
          chmod +x android/gradlew

      - name: Gradle ${gradleTask}
        working-directory: android
        run: ./gradlew ${gradleTask}

      - name: Upload Artifact
        uses: actions/upload-artifact@v4
        with:
          name: ${slug}-${input.profile}
          path: ${artifactPath}
`;
}

function hasFileMatching(files: ApkFileSample[], pattern: RegExp): boolean {
  return files.some((f) => pattern.test(f.name.toLowerCase()));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function runApkDiagnosticSimulation(input: ApkSimulationInput): ApkDiagnosticReport {
  const pkg = input.packageId.trim();
  const ver = input.versionName.trim();
  const now = new Date().toISOString();
  const checks: DiagnosticCheck[] = [];

  // 1. Package ID validation
  const pkgValid = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(pkg);
  checks.push({
    id: 'package-id',
    category: 'Identidade',
    title: 'Identificador de pacote (Package ID)',
    status: pkgValid ? 'ok' : 'erro',
    detail: pkgValid
      ? `Formato reverse-DNS válido: ${pkg}.`
      : `O identificador "${pkg || '(vazio)'}" não cumpre o padrão Android (ex.: pt.ravostudio.minhaapp).`,
    recommendation: pkgValid
      ? 'Mantém este ID fixo após a primeira publicação na loja.'
      : 'Use apenas letras minúsculas, números ou underscore, com pelo menos 3 segmentos separados por ponto.',
  });

  // 2. Versioning validation
  const semverValid = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(ver);
  const codeValid = Number.isInteger(input.versionCode) && input.versionCode >= 1;
  checks.push({
    id: 'versioning',
    category: 'Identidade',
    title: 'Versionamento (versionName & versionCode)',
    status: semverValid && codeValid ? 'ok' : 'erro',
    detail:
      semverValid && codeValid
        ? `Versão ${ver} (código ${input.versionCode}) pronta para controlo de atualizações.`
        : `Versão "${ver}" ou versionCode "${input.versionCode}" inválido.`,
    recommendation:
      semverValid && codeValid
        ? 'Incrementa o versionCode em cada nova compilação enviada aos utilizadores.'
        : 'Usa formato X.Y.Z (ex.: 1.0.0) e versionCode inteiro >= 1.',
  });

  // 3. SDK compatibility
  if (input.targetSdk < input.minSdk) {
    checks.push({
      id: 'sdk-range',
      category: 'SDK & Loja',
      title: 'Intervalo minSdk / targetSdk',
      status: 'erro',
      detail: `targetSdk (${input.targetSdk}) não pode ser inferior ao minSdk (${input.minSdk}).`,
      recommendation: 'Define targetSdk igual ou superior ao minSdk (recomendado: minSdk 24, targetSdk 35).',
    });
  } else if (input.targetSdk < 34) {
    checks.push({
      id: 'sdk-range',
      category: 'SDK & Loja',
      title: 'Intervalo minSdk / targetSdk',
      status: 'aviso',
      detail: `targetSdk ${input.targetSdk} funciona localmente, mas fica abaixo do mínimo exigido pela Google Play (API 34/35).`,
      recommendation: 'Atualiza targetSdk para API 35 antes de publicar em loja.',
    });
  } else {
    checks.push({
      id: 'sdk-range',
      category: 'SDK & Loja',
      title: 'Intervalo minSdk / targetSdk',
      status: 'ok',
      detail: `Compatível de Android ${input.minSdk >= 28 ? '9.0' : input.minSdk >= 26 ? '8.0' : '7.0'} (API ${input.minSdk}) até API ${input.targetSdk}.`,
      recommendation: 'Cumpre os requisitos atuais de API da Google Play.',
    });
  }

  // 4. Artifact profile & Play Store format
  if (input.profile === 'aab') {
    checks.push({
      id: 'profile-format',
      category: 'SDK & Loja',
      title: 'Formato do pacote (AAB / APK)',
      status: 'ok',
      detail: 'Perfil Google Play App Bundle (.aab) selecionado — formato oficial para publicação.',
      recommendation: 'Configura a keystore de assinatura no GitHub Secrets antes da release.',
    });
  } else if (input.profile === 'release') {
    checks.push({
      id: 'profile-format',
      category: 'SDK & Loja',
      title: 'Formato do pacote (AAB / APK)',
      status: 'aviso',
      detail: 'APK Release gerado sem assinatura de produção fica como app-release-unsigned.apk.',
      recommendation: 'Para distribuir fora da loja assina com keytool/apksigner; para Play Store usa .aab.',
    });
  } else {
    checks.push({
      id: 'profile-format',
      category: 'SDK & Loja',
      title: 'Formato do pacote (AAB / APK)',
      status: 'ok',
      detail: 'APK Debug ideal para instalação direta e testes no telemóvel.',
      recommendation: 'Muda para Release ou AAB quando a versão estiver validada.',
    });
  }

  // 5. Cleartext / HTTPS security
  checks.push({
    id: 'cleartext',
    category: 'Segurança',
    title: 'Política HTTPS / Tráfego Cleartext',
    status: input.blockCleartext ? 'ok' : 'aviso',
    detail: input.blockCleartext
      ? 'Tráfego HTTP não encriptado bloqueado (cleartextTrafficPermitted=false).'
      : 'Tráfego HTTP em texto simples está permitido — risco de interceção em redes públicas.',
    recommendation: input.blockCleartext
      ? 'Excelente prática para produção e auditoria de segurança.'
      : 'Ativa o bloqueio de HTTP sem HTTPS sempre que possível.',
  });

  // 6. Minification / R8
  checks.push({
    id: 'minify-r8',
    category: 'Pacote & Assets',
    title: 'Otimização & Minificação (R8 / ProGuard)',
    status: input.minifyEnabled ? 'ok' : input.profile === 'debug' ? 'ok' : 'aviso',
    detail: input.minifyEnabled
      ? 'R8 ativo: reduz tamanho de bytecode DEX e remove código não usado.'
      : input.profile === 'debug'
        ? 'Desativado em Debug para compilações rápidas e depuração clara.'
        : 'R8 desativado em perfil de distribuição — o pacote final ficará maior.',
    recommendation: input.minifyEnabled
      ? 'Valida regras ProGuard se usares plugins nativos com reflexão.'
      : 'Ativa minificação R8 para builds Release e AAB.',
  });

  // 7. Sensitive permissions audit
  const sensitiveSelected = ANDROID_PERMISSIONS.filter(
    (p) => p.sensitive && input.permissions.includes(p.key),
  );
  if (sensitiveSelected.length > 0) {
    const names = sensitiveSelected.map((s) => s.key).join(', ');
    const usesLegacyStorage = input.permissions.includes('READ_EXTERNAL_STORAGE');
    checks.push({
      id: 'permissions-audit',
      category: 'Permissões',
      title: 'Auditoria de permissões do Manifesto',
      status: usesLegacyStorage && input.targetSdk >= 33 ? 'aviso' : 'ok',
      detail: `${input.permissions.length} permissão(ões) declarada(s). Sensíveis: ${names}.`,
      recommendation:
        usesLegacyStorage && input.targetSdk >= 33
          ? 'No Android 13+, READ_EXTERNAL_STORAGE está obsoleta; usa o seletor nativo de ficheiros.'
          : 'Exibe um aviso claro ao utilizador antes de pedir cada permissão sensível em runtime.',
    });
  } else {
    checks.push({
      id: 'permissions-audit',
      category: 'Permissões',
      title: 'Auditoria de permissões do Manifesto',
      status: 'ok',
      detail: `Princípio de privilégio mínimo: ${input.permissions.length} permissão(ões) básica(s), nenhuma sensível.`,
      recommendation: 'Facilita aprovação rápida na Play Store.',
    });
  }

  // 8. Attached project files check
  const fileCount = input.files.length;
  const hasHtml = hasFileMatching(input.files, /index\.html?$/);
  const hasManifest = hasFileMatching(input.files, /manifest\.(json|webmanifest)$/);
  const hasCap = hasFileMatching(input.files, /capacitor\.config\.(json|ts|js)$/);
  const hasWorkflow = hasFileMatching(input.files, /android.*\.ya?ml$/);

  if (fileCount === 0) {
    checks.push({
      id: 'workspace-files',
      category: 'Pacote & Assets',
      title: 'Ficheiros do projeto inspecionados',
      status: 'aviso',
      detail: 'Ainda não existem ficheiros anexados neste projeto — simulação feita com estrutura base padrão.',
      recommendation: 'Anexa os ficheiros do projeto (HTML, ZIP, manifest ou código) para um diagnóstico mais rigoroso.',
    });
  } else {
    const found: string[] = [];
    if (hasHtml) found.push('index.html');
    if (hasManifest) found.push('manifest');
    if (hasCap) found.push('capacitor.config');
    if (hasWorkflow) found.push('workflow CI');
    checks.push({
      id: 'workspace-files',
      category: 'Pacote & Assets',
      title: 'Ficheiros do projeto inspecionados',
      status: found.length >= 2 ? 'ok' : 'aviso',
      detail: `${fileCount} ficheiro(s) analisado(s). Reconhecido(s): ${found.length > 0 ? found.join(', ') : 'nenhum ficheiro de manifesto/entrada Android'}.`,
      recommendation:
        found.length >= 2
          ? 'Estrutura web/híbrida bem preparada para Capacitor.'
          : 'Inclui pelo menos index.html, manifest.json e o workflow CI descarregado abaixo.',
    });
  }

  // 9. Offline PWA readiness
  checks.push({
    id: 'offline-pwa',
    category: 'Pacote & Assets',
    title: 'Preparação Offline / PWA',
    status: input.offlinePwa ? 'ok' : 'aviso',
    detail: input.offlinePwa
      ? 'Cache offline ativado para arranque rápido mesmo sem dados móveis.'
      : 'Sem modo offline declarado — a app dependerá sempre de ligação ativa.',
    recommendation: input.offlinePwa
      ? 'Mantém assets essenciais leves (< 3 MB) para carregamento ágil em redes móveis.'
      : 'Ativa o suporte offline para maior fiabilidade em telemóveis Android.',
  });

  // Calculate size estimate
  const rawFilesBytes = input.files.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0);
  const rawFilesMb = Math.max(0.4, rawFilesBytes / (1024 * 1024));
  const webAssetsMb = round1(Math.min(28, rawFilesMb * (input.minifyEnabled ? 0.65 : 1) + (input.offlinePwa ? 0.3 : 0)));
  const runtimeMb = round1(input.profile === 'aab' ? 3.2 : 4.4);
  const dexMb = round1(input.minifyEnabled ? 1.4 : input.profile === 'debug' ? 3.6 : 2.8);
  const resourcesMb = round1(0.9 + input.permissions.length * 0.08);
  const signingMb = round1(input.profile === 'aab' ? 0.2 : 0.3);
  const estimatedSizeMb = round1(webAssetsMb + runtimeMb + dexMb + resourcesMb + signingMb);

  const breakdown: SizeBreakdownItem[] = [
    { label: 'Runtime WebView / Capacitor', mb: runtimeMb, colorClass: 'bg-[#00E5FF]' },
    { label: 'Bytecode DEX & Plugins', mb: dexMb, colorClass: 'bg-indigo-500' },
    { label: 'Assets Web & Ficheiros', mb: webAssetsMb, colorClass: 'bg-emerald-500' },
    { label: 'Recursos, Ícones & Assinatura', mb: round1(resourcesMb + signingMb), colorClass: 'bg-[#E6C26E]' },
  ];

  // Scores
  const errors = checks.filter((c) => c.status === 'erro').length;
  const warnings = checks.filter((c) => c.status === 'aviso').length;
  const passed = checks.filter((c) => c.status === 'ok').length;

  const overallStatus: ApkDiagnosticReport['overallStatus'] =
    errors > 0 ? 'bloqueado' : warnings > 0 ? 'atencao' : 'pronto';

  const readinessLabel =
    overallStatus === 'pronto'
      ? 'PRONTO PARA CI/CD ANDROID'
      : overallStatus === 'atencao'
        ? 'ATENÇÃO RECOMENDADA'
        : 'BLOQUEADO POR ERROS';

  const summary =
    overallStatus === 'pronto'
      ? `Todas as ${passed} verificações passaram. Estimativa final de ${estimatedSizeMb} MB (${input.profile.toUpperCase()}).`
      : overallStatus === 'atencao'
        ? `${passed} OK e ${warnings} aviso(s) encontrado(s). O pacote pode avançar, mas vale rever as recomendações.`
        : `${errors} erro(s) crítico(s) impedem a compilação limpa. Corrige os itens marcados antes de enviar para CI/CD.`;

  // Simulated Gradle / Capacitor pipeline steps
  const hasIdentityErr = checks.some((c) => (c.id === 'package-id' || c.id === 'versioning' || c.id === 'sdk-range') && c.status === 'erro');
  const gradleTask = input.profile === 'aab' ? 'bundleRelease' : input.profile === 'release' ? 'assembleRelease' : 'assembleDebug';
  const outName =
    input.profile === 'aab'
      ? 'app-release.aab'
      : input.profile === 'release'
        ? 'app-release-unsigned.apk'
        : 'app-debug.apk';

  const steps: ApkBuildStep[] = [
    {
      id: 'pre-check',
      label: '1. Pré-verificação de Identidade e SDK',
      command: `ravo-diag check --id ${pkg || '(vazio)'} --min ${input.minSdk} --target ${input.targetSdk}`,
      status: hasIdentityErr ? 'erro' : 'ok',
      durationMs: 420,
      logLines: [
        `> A validar packageId="${pkg}" version="${ver}" (${input.versionCode})`,
        hasIdentityErr
          ? '✗ ERRO: Falha nos parâmetros obrigatórios de identidade ou intervalo SDK.'
          : `✓ Identidade e SDK válidos (API ${input.minSdk} → ${input.targetSdk}).`,
      ],
    },
    {
      id: 'web-assets',
      label: '2. Empacotamento de Assets Web (dist/)',
      command: 'npm run build && ls -lh dist/',
      status: hasIdentityErr ? 'skipped' : fileCount === 0 ? 'aviso' : 'ok',
      durationMs: hasIdentityErr ? 0 : 880,
      logLines: hasIdentityErr
        ? ['⊘ Ignorado devido a erro na etapa anterior.']
        : [
            `> Ficheiros inspecionados: ${fileCount} (estimado ${webAssetsMb} MB comprimido)`,
            input.offlinePwa ? '✓ Service Worker e manifesto offline verificados.' : '! Aviso: modo offline desativado.',
          ],
    },
    {
      id: 'cap-sync',
      label: '3. Sincronização Capacitor Android',
      command: 'npx cap sync android',
      status: hasIdentityErr ? 'skipped' : hasCap ? 'ok' : 'aviso',
      durationMs: hasIdentityErr ? 0 : 640,
      logLines: hasIdentityErr
        ? ['⊘ Ignorado devido a erro na etapa anterior.']
        : [
            `> A gerar configuração capacitor.config.json (appId=${pkg})`,
            hasCap
              ? '✓ capacitor.config encontrado nos ficheiros do projeto.'
              : '! Aviso: capacitor.config será gerado automaticamente pelo kit.',
            '✓ Plugins StatusBar e SplashScreen sincronizados.',
          ],
    },
    {
      id: 'manifest-audit',
      label: '4. Auditoria AndroidManifest & Rede',
      command: 'ravo-diag manifest --permissions',
      status: hasIdentityErr ? 'skipped' : !input.blockCleartext || sensitiveSelected.some((p) => p.key === 'READ_EXTERNAL_STORAGE' && input.targetSdk >= 33) ? 'aviso' : 'ok',
      durationMs: hasIdentityErr ? 0 : 510,
      logLines: hasIdentityErr
        ? ['⊘ Ignorado devido a erro na etapa anterior.']
        : [
            `> Permissões declaradas: ${input.permissions.join(', ') || 'nenhuma'}`,
            input.blockCleartext
              ? '✓ network_security_config.xml: cleartextTrafficPermitted="false".'
              : '! Aviso: tráfego HTTP não encriptado permitido.',
          ],
    },
    {
      id: 'gradle-compile',
      label: `5. Simulação Gradle (${gradleTask})`,
      command: `./gradlew ${gradleTask}`,
      status: hasIdentityErr ? 'skipped' : input.minifyEnabled || input.profile === 'debug' ? 'ok' : 'aviso',
      durationMs: hasIdentityErr ? 0 : 1450,
      logLines: hasIdentityErr
        ? ['⊘ Ignorado devido a erro na etapa anterior.']
        : [
            `> Task :app:compile${input.profile === 'debug' ? 'Debug' : 'Release'}JavaWithJavac`,
            `> Task :app:dexBuilder${input.profile === 'debug' ? 'Debug' : 'Release'} (${dexMb} MB DEX)`,
            input.minifyEnabled ? '✓ R8 shrinker ativo: recursos e bytecode otimizados.' : '! Sem minificação R8.',
          ],
    },
    {
      id: 'sign-align',
      label: '6. Assinatura & Verificação de Alinhamento',
      command: input.profile === 'debug' ? 'zipalign -c -v 4 app-debug.apk' : `jarsigner / apksigner (${input.profile})`,
      status: hasIdentityErr ? 'skipped' : input.profile === 'release' ? 'aviso' : 'ok',
      durationMs: hasIdentityErr ? 0 : 490,
      logLines: hasIdentityErr
        ? ['⊘ Ignorado devido a erro na etapa anterior.']
        : input.profile === 'debug'
          ? ['✓ Assinado com debug.keystore simulado (pronto para testes locais).']
          : input.profile === 'release'
            ? ['! Aviso: release APK requer keystore de produção no CI/CD (GitHub Secrets).']
            : ['✓ Pipeline AAB pronta para assinatura automática e envio à Google Play Console.'],
    },
    {
      id: 'package-report',
      label: '7. Relatório Final de Pacote (Simulação)',
      command: `ls -lh output/${outName}`,
      status: hasIdentityErr ? 'erro' : warnings > 0 ? 'aviso' : 'ok',
      durationMs: 260,
      logLines: hasIdentityErr
        ? ['✗ Simulação terminada com erros bloqueantes. Reveja o diagnóstico acima.']
        : [
            `✓ Artefato simulado: ${outName} (~${estimatedSizeMb} MB)`,
            'ℹ Nota honesta: este relatório é uma simulação de diagnóstico no navegador.',
            'ℹ Para gerar o ficheiro binário real, execute o workflow .yml no GitHub Actions.',
          ],
    },
  ];

  const totalDurationMs = steps.reduce((sum, s) => sum + s.durationMs, 0);
  const consoleLog = steps
    .map((s) => `$ ${s.command}\n${s.logLines.join('\n')}`)
    .join('\n\n');

  return {
    id: `apk_sim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    input,
    overallStatus,
    readinessLabel,
    summary,
    score: {
      passed,
      warnings,
      errors,
      total: checks.length,
    },
    estimatedSizeMb,
    breakdown,
    checks,
    steps,
    totalDurationMs,
    consoleLog,
  };
}

export function diagnosticReportToMarkdown(report: ApkDiagnosticReport): string {
  const lines: string[] = [
    `# Relatório de Diagnóstico APK — ${report.input.projectName}`,
    '',
    `- **Data:** ${new Date(report.createdAt).toLocaleString('pt-PT')}`,
    `- **Estado:** ${report.readinessLabel}`,
    `- **Package ID:** \`${report.input.packageId}\``,
    `- **Versão:** ${report.input.versionName} (código ${report.input.versionCode})`,
    `- **Perfil:** ${report.input.profile.toUpperCase()}`,
    `- **SDK:** minSdk ${report.input.minSdk} / targetSdk ${report.input.targetSdk}`,
    `- **Tamanho estimado:** ~${report.estimatedSizeMb} MB`,
    `- **Pontuação:** ${report.score.passed}/${report.score.total} OK · ${report.score.warnings} aviso(s) · ${report.score.errors} erro(s)`,
    '',
    '> Nota honesta: este relatório resulta de uma simulação de validação local no RAVO STUDIO. A compilação binária real do ficheiro `.apk`/`.aab` deve ser executada no GitHub Actions ou no Android Studio.',
    '',
    '## Estimativa de Tamanho',
    ...report.breakdown.map((b) => `- ${b.label}: **${b.mb} MB**`),
    '',
    '## Verificações de Diagnóstico',
    ...report.checks.map(
      (c) =>
        `### [${c.status.toUpperCase()}] ${c.title} (${c.category})\n- **Detalhe:** ${c.detail}\n- **Recomendação:** ${c.recommendation}`,
    ),
    '',
    '## Console Simulado da Pipeline',
    '```text',
    report.consoleLog,
    '```',
  ];
  return lines.join('\n');
}

export function loadApkSimulationHistory(projectId: string): ApkDiagnosticReport[] {
  try {
    const raw = window.localStorage.getItem(`${HISTORY_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ApkDiagnosticReport[]) : [];
  } catch {
    return [];
  }
}

export function saveApkSimulationReport(
  projectId: string,
  report: ApkDiagnosticReport,
): ApkDiagnosticReport[] {
  const prev = loadApkSimulationHistory(projectId);
  const next = [report, ...prev].slice(0, MAX_HISTORY);
  try {
    window.localStorage.setItem(`${HISTORY_PREFIX}${projectId}`, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function clearApkSimulationHistory(projectId: string): void {
  try {
    window.localStorage.removeItem(`${HISTORY_PREFIX}${projectId}`);
  } catch {
    // ignore
  }
}
