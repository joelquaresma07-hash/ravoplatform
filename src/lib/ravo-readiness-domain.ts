export type ReadinessStatus = 'pass' | 'warn' | 'action_required';

export type ReadinessCategory =
  | 'security'
  | 'persistence'
  | 'ai'
  | 'billing'
  | 'mobile';

export interface ReadinessInput {
  jwtSource: 'env' | 'ephemeral' | 'weak';
  masterKeySource: 'env' | 'ephemeral' | 'weak';
  geminiConfigured: boolean;
  storageMode: 'json-file' | 'external-db';
  securityHeadersEnabled: boolean;
  requestCorrelationEnabled: boolean;
  globalErrorHandlerEnabled: boolean;
  billingMode: 'simulation' | 'live';
  payoutMode: 'preparation' | 'live';
  storeValidatorReady: boolean;
  googlePlayMerchantAngolaSupported: boolean;
  nodeEnv: string;
}

export interface ReadinessCheckItem {
  id: string;
  category: ReadinessCategory;
  title: string;
  status: ReadinessStatus;
  summary: string;
  recommendation: string;
}

export interface ReadinessReport {
  score: number;
  passed: number;
  warnings: number;
  actionRequired: number;
  readyForProduction: boolean;
  checks: ReadinessCheckItem[];
}

export function evaluateProductionReadiness(input: ReadinessInput): ReadinessReport {
  const checks: ReadinessCheckItem[] = [
    {
      id: 'jwt_secret',
      category: 'security',
      title: 'Chave de Sessão (JWT_SECRET)',
      status: input.jwtSource === 'env' ? 'pass' : 'action_required',
      summary:
        input.jwtSource === 'env'
          ? 'Definida por variável de ambiente forte (>= 24 caracteres).'
          : input.jwtSource === 'weak'
            ? 'Definida, mas demasiado curta (< 24 caracteres).'
            : 'Ausente — usa chave efémera que invalida sessões após reinício.',
      recommendation:
        input.jwtSource === 'env'
          ? 'Manter rotação periódica em segredos do ambiente de produção.'
          : 'Gerar uma chave aleatória com pelo menos 32 bytes e definir JWT_SECRET no servidor.',
    },
    {
      id: 'master_key',
      category: 'security',
      title: 'Chave Mestra do Cofre (MASTER_KEY)',
      status: input.masterKeySource === 'env' ? 'pass' : 'action_required',
      summary:
        input.masterKeySource === 'env'
          ? 'Definida por variável de ambiente forte para cifra AES-256-GCM.'
          : input.masterKeySource === 'weak'
            ? 'Definida, mas demasiado curta (< 24 caracteres).'
            : 'Ausente — segredos guardados no cofre não sobrevivem a reinícios.',
      recommendation:
        input.masterKeySource === 'env'
          ? 'Efetuar backup seguro fora do repositório.'
          : 'Definir MASTER_KEY (>= 32 caracteres) antes de guardar segredos reais de clientes.',
    },
    {
      id: 'http_hardening',
      category: 'security',
      title: 'Cabeçalhos HTTP, Correlação & Erros',
      status:
        input.securityHeadersEnabled &&
        input.requestCorrelationEnabled &&
        input.globalErrorHandlerEnabled
          ? 'pass'
          : 'warn',
      summary:
        input.securityHeadersEnabled &&
        input.requestCorrelationEnabled &&
        input.globalErrorHandlerEnabled
          ? 'Ativos nosniff, referrer-policy, x-request-id e handler JSON seguro (sem stack traces).'
          : 'Parte da proteção de cabeçalhos ou tratamento global de erros está em falta.',
      recommendation:
        input.securityHeadersEnabled &&
        input.requestCorrelationEnabled &&
        input.globalErrorHandlerEnabled
          ? 'Manter políticas ativas compatíveis com iframe/PWA.'
          : 'Ativar middleware de cabeçalhos, ID de correlação e error handler global no servidor.',
    },
    {
      id: 'persistence',
      category: 'persistence',
      title: 'Base de Dados Persistente',
      status: input.storageMode === 'external-db' ? 'pass' : 'action_required',
      summary:
        input.storageMode === 'external-db'
          ? 'Base de dados externa ativa com suporte a concorrência e backups.'
          : 'A gravar localmente em ficheiro JSON (adequado a MVP/demo, não a escala).',
      recommendation:
        input.storageMode === 'external-db'
          ? 'Confirmar backups automáticos e regras de acesso.'
          : 'Migrar para PostgreSQL ou Firestore antes de abrir a vários utilizadores simultâneos.',
    },
    {
      id: 'ai_engine',
      category: 'ai',
      title: 'Motor de IA (Gemini API)',
      status: input.geminiConfigured ? 'pass' : 'warn',
      summary: input.geminiConfigured
        ? 'Chave de servidor configurada; fallback determinístico offline também disponível.'
        : 'Sem chave de servidor — a funcionar apenas com os 7 cenários determinísticos offline.',
      recommendation: input.geminiConfigured
        ? 'Monitorizar quotas e manter fallback offline ativo.'
        : 'Configurar GEMINI_API_KEY no servidor para análises e código em tempo real.',
    },
    {
      id: 'billing_live',
      category: 'billing',
      title: 'Checkout & Códigos Pocketsflow',
      status: input.billingMode === 'live' ? 'pass' : 'warn',
      summary:
        input.billingMode === 'live'
          ? 'Integração real de checkout e webhooks validados.'
          : 'Modo preparação/simulação local (códigos RAVO-PRO-XXXX sem cobrança real).',
      recommendation:
        input.billingMode === 'live'
          ? 'Auditar webhooks de renovação e cancelamento.'
          : 'Ligar webhook assinado da Pocketsflow com códigos de uso único e expiração.',
    },
    {
      id: 'payout_live',
      category: 'billing',
      title: 'Fluxo de Levantamentos (USD / Angola)',
      status: input.payoutMode === 'live' ? 'pass' : 'warn',
      summary:
        input.payoutMode === 'live'
          ? 'Liquidação integrada e conciliada.'
          : 'Pedidos registados como pendentes em preparação (sem transferência automática).',
      recommendation:
        input.payoutMode === 'live'
          ? 'Manter reconciliação fiscal (IVA 14% Angola).'
          : 'Definir aprovação financeira manual e comprovativo de transferência antes de ativar.',
    },
    {
      id: 'mobile_store',
      category: 'mobile',
      title: 'Prontidão Lojas Móveis (.aab / .ipa)',
      status: input.storeValidatorReady ? 'pass' : 'warn',
      summary: input.googlePlayMerchantAngolaSupported
        ? 'Validador ativo e contas Merchant disponíveis.'
        : 'Validador .aab/.ipa e eas.json prontos. Nota honesta: Google Play Merchant não é suportado diretamente em Angola.',
      recommendation:
        'Para apps pagas em Angola, usar checkout externo legal (ex.: Pocketsflow MoR) ou Apple App Store.',
    },
  ];

  let passed = 0;
  let warnings = 0;
  let actionRequired = 0;
  for (const c of checks) {
    if (c.status === 'pass') passed += 1;
    else if (c.status === 'warn') warnings += 1;
    else actionRequired += 1;
  }

  const weighted = passed * 1 + warnings * 0.5;
  const score = Math.round((weighted / checks.length) * 100);

  return {
    score,
    passed,
    warnings,
    actionRequired,
    readyForProduction: actionRequired === 0,
    checks,
  };
}

export function buildEnvProductionTemplate(): string {
  return [
    '# RAVO STUDIO — Modelo de variáveis para produção (sem segredos reais)',
    'NODE_ENV=production',
    'APP_URL=https://teu-dominio.com',
    '',
    '# Gerar com: openssl rand -hex 32 (mínimo 32 bytes cada)',
    'JWT_SECRET=SUBSTITUIR_POR_CHAVE_ALEATORIA_64_HEX',
    'MASTER_KEY=SUBSTITUIR_POR_CHAVE_ALEATORIA_64_HEX',
    '',
    '# IA no servidor (nunca expor no cliente)',
    'GEMINI_API_KEY=SUBSTITUIR_NO_COFRE_DO_SERVIDOR',
    '',
    '# Desativar HMR em servidores de produção/nuvem',
    'DISABLE_HMR=true',
    '',
  ].join('\n');
}
