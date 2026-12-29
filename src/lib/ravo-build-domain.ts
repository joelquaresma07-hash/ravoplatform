export type BuildPlatform = 'android' | 'ios';

export type BuildStatus =
  | 'queued'
  | 'building'
  | 'built'
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'failed';

export interface StoreBuildRecord {
  id: string;
  platform: BuildPlatform;
  artifactFormat: 'aab' | 'apk' | 'ipa';
  version: string;
  status: BuildStatus;
  notes?: string;
  createdAt?: string;
}

export interface StoreSubmissionCheck {
  allowed: boolean;
  reason: string;
  requiredFormat: 'aab' | 'ipa';
  storeName: 'Google Play Store' | 'Apple App Store';
}

export const BUILD_STATUS_LABELS_PT: Record<BuildStatus, string> = {
  queued: 'Em fila',
  building: 'A construir',
  built: 'Build gerada',
  submitted: 'Submetida',
  in_review: 'Em revisão',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  failed: 'Falhou',
};

export const TERMINAL_BUILD_STATUSES: ReadonlySet<BuildStatus> = new Set<BuildStatus>([
  'approved',
  'rejected',
  'failed',
]);

export function buildStatusLabel(status: BuildStatus): string {
  return BUILD_STATUS_LABELS_PT[status] ?? status;
}

export function isTerminalStatus(status: BuildStatus): boolean {
  return TERMINAL_BUILD_STATUSES.has(status);
}

export function canSubmitToStore(build: StoreBuildRecord): StoreSubmissionCheck {
  const isAndroid = build.platform === 'android';
  const requiredFormat: 'aab' | 'ipa' = isAndroid ? 'aab' : 'ipa';
  const storeName: 'Google Play Store' | 'Apple App Store' = isAndroid
    ? 'Google Play Store'
    : 'Apple App Store';

  if (build.status !== 'built') {
    return {
      allowed: false,
      reason: `Apenas builds com estado "Build gerada" podem ser submetidas (estado atual: ${buildStatusLabel(build.status)}).`,
      requiredFormat,
      storeName,
    };
  }

  if (isAndroid && build.artifactFormat !== 'aab') {
    return {
      allowed: false,
      reason:
        build.artifactFormat === 'apk'
          ? 'Ficheiros .apk servem apenas para testes locais/preview. A Google Play Store exige formato .aab (Android App Bundle).'
          : `Formato inválido (${build.artifactFormat}) para Android. É obrigatório .aab.`,
      requiredFormat,
      storeName,
    };
  }

  if (!isAndroid && build.artifactFormat !== 'ipa') {
    return {
      allowed: false,
      reason: `A Apple App Store exige ficheiro .ipa assinado (formato atual: .${build.artifactFormat}).`,
      requiredFormat,
      storeName,
    };
  }

  return {
    allowed: true,
    reason: `Build ${build.version} (.${build.artifactFormat}) elegível para submissão na ${storeName}.`,
    requiredFormat,
    storeName,
  };
}

export const EAS_JSON_TEMPLATE = {
  cli: {
    version: '>= 12.0.0',
    appVersionSource: 'remote',
  },
  build: {
    development: {
      developmentClient: true,
      distribution: 'internal',
      android: {
        buildType: 'apk',
      },
    },
    preview: {
      distribution: 'internal',
      android: {
        buildType: 'apk',
      },
    },
    production: {
      autoIncrement: true,
      android: {
        buildType: 'app-bundle',
      },
      ios: {
        simulator: false,
      },
    },
  },
  submit: {
    production: {
      android: {
        track: 'internal',
      },
      ios: {},
    },
  },
} as const;

export const ANGOLA_STORE_REALITY = [
  {
    platform: 'Google Play Developer (Apps Gratuitas)',
    supportedInAngola: true,
    statusLabel: 'Suportado',
    note: 'É possível registar conta de programador e publicar apps gratuitas (.aab).',
  },
  {
    platform: 'Google Play Merchant (Apps Pagas / IAP direto)',
    supportedInAngola: false,
    statusLabel: 'Não suportado',
    note: 'Contas Merchant não estão disponíveis diretamente para Angola. Não usamos "contas virtuais" fictícias para contornar regras.',
  },
  {
    platform: 'Apple App Store',
    supportedInAngola: true,
    statusLabel: 'Suportado',
    note: 'Publicação e distribuição suportadas via Apple Developer Program (requer ficheiro .ipa e macOS/EAS Build).',
  },
] as const;
