export type PayoutStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type PayoutMethod = 'airtm' | 'bank_transfer' | 'mobile_money';

export interface PayoutRequest {
  id: string;
  userId: string;
  amountUSD: number;
  method: PayoutMethod;
  status: PayoutStatus;
  mode: 'preparation_only';
  honestyNote: string;
  createdAt: string;
}

export const MIN_PAYOUT_USD = 1.0;
export const MAX_PAYOUT_USD = 10000.0;

export const POCKETSFLOW_HONESTY_COPY =
  'A compra Pro é feita via Pocketsflow (fora da app). Recebes um código de ativação.';

export const PAYOUT_METHOD_LABELS_PT: Record<PayoutMethod, string> = {
  airtm: 'Airtm (Conta virtual USD → PayPal / Banco local)',
  bank_transfer: 'Transferência Bancária (AOA / Banco Angolano)',
  mobile_money: 'Mobile Money (Pay4all / é-Kwanza)',
};

export const PAYOUT_STATUS_LABELS_PT: Record<PayoutStatus, string> = {
  pending: 'Pendente (preparação)',
  processing: 'Em processamento',
  completed: 'Concluído',
  failed: 'Falhou',
  cancelled: 'Cancelado',
};

export function validatePayoutAmount(amountUSD: number): {
  valid: boolean;
  normalized: number;
  error?: string;
} {
  if (typeof amountUSD !== 'number' || !Number.isFinite(amountUSD)) {
    return { valid: false, normalized: 0, error: 'O valor do levantamento deve ser um número válido.' };
  }
  const normalized = Math.round(amountUSD * 100) / 100;
  if (normalized <= 0) {
    return { valid: false, normalized, error: 'O valor deve ser superior a zero.' };
  }
  if (normalized < MIN_PAYOUT_USD) {
    return {
      valid: false,
      normalized,
      error: `O valor mínimo de levantamento é US$${MIN_PAYOUT_USD.toFixed(2)}.`,
    };
  }
  if (normalized > MAX_PAYOUT_USD) {
    return {
      valid: false,
      normalized,
      error: `O valor máximo por pedido é US$${MAX_PAYOUT_USD.toLocaleString('en-US', { minimumFractionDigits: 2 })}.`,
    };
  }
  return { valid: true, normalized };
}

export function createPayoutRequest(
  userId: string,
  amountUSD: number,
  method: PayoutMethod,
  id = `pay_${Math.random().toString(36).slice(2, 10)}`,
  nowIso = new Date().toISOString(),
): PayoutRequest {
  if (!userId.trim()) {
    throw new Error('Utilizador obrigatório para criar pedido de levantamento.');
  }
  const check = validatePayoutAmount(amountUSD);
  if (!check.valid) {
    throw new Error(check.error ?? 'Valor de levantamento inválido.');
  }
  return {
    id,
    userId: userId.trim(),
    amountUSD: check.normalized,
    method,
    status: 'pending',
    mode: 'preparation_only',
    honestyNote:
      'Registo de preparação guardado localmente no servidor. Não executa transferência bancária real automática.',
    createdAt: nowIso,
  };
}

export interface PayoutPathInfo {
  id: string;
  name: string;
  role: string;
  fees: string;
  ivaHandling: string;
  angolaFlow: string;
  statusTag: 'principal' | 'alternativa' | 'planeado';
}

export const ANGOLA_PAYOUT_PATHS: PayoutPathInfo[] = [
  {
    id: 'pocketsflow',
    name: 'Pocketsflow (Merchant of Record)',
    role: 'Venda do plano Pro via checkout externo com código de ativação',
    fees: '2% + taxa de cartão',
    ivaHandling: 'Trata IVA Angola (14%) e conformidade fiscal como MoR',
    angolaFlow: 'Checkout global → Pocketsflow → liquidação em banco angolano (AOA)',
    statusTag: 'principal',
  },
  {
    id: 'airtm',
    name: 'Airtm',
    role: 'Intermediação de saldos USD para programadores em Angola',
    fees: 'Taxas variáveis P2P / conversão',
    ivaHandling: 'Responsabilidade fiscal do criador',
    angolaFlow: 'Conta virtual USD → PayPal / câmbio P2P → banco local',
    statusTag: 'alternativa',
  },
  {
    id: 'zeam-dukascopy',
    name: 'Zeam / Dukascopy',
    role: 'Receção internacional multi-moeda',
    fees: 'Spread cambial e manutenção',
    ivaHandling: 'Responsabilidade fiscal do criador',
    angolaFlow: 'EUR/USD internacional → transferência SWIFT/cartão',
    statusTag: 'alternativa',
  },
  {
    id: 'pay4all-ekwanza',
    name: 'Pay4all / é-Kwanza',
    role: 'Recebimento local em Angola para clientes nacionais',
    fees: 'Tarifa local de carteira/multicaixa',
    ivaHandling: 'Emissão local em AOA conforme enquadramento fiscal',
    angolaFlow: 'Pagamento móvel local → carteira é-Kwanza → banco AOA',
    statusTag: 'planeado',
  },
  {
    id: 'apple-app-store',
    name: 'Apple App Store',
    role: 'Distribuição e compras iOS oficiais',
    fees: '15% (Small Business) a 30%',
    ivaHandling: 'Gerido pela Apple em compras dentro da loja',
    angolaFlow: 'App Store Connect → payout bancário internacional',
    statusTag: 'alternativa',
  },
];

export interface EcpmRow {
  format: string;
  angolaRangeUsd: string;
  usaRangeUsd: string;
  notesPt: string;
}

export const ECPM_COMPARISON_DATA: EcpmRow[] = [
  {
    format: 'Banner',
    angolaRangeUsd: '$0.05 – $0.25',
    usaRangeUsd: '$0.80 – $2.50',
    notesPt: 'Baixo impacto e baixa receita unitária; evitado na experiência RAVO.',
  },
  {
    format: 'Interstitial',
    angolaRangeUsd: '$0.30 – $1.20',
    usaRangeUsd: '$4.00 – $12.00',
    notesPt: 'Pode interromper o fluxo de trabalho técnico; não usado.',
  },
  {
    format: 'Rewarded Video',
    angolaRangeUsd: '$0.60 – $2.20',
    usaRangeUsd: '$8.00 – $22.00',
    notesPt: 'Conceito opcional "moeda de troca" apenas para Free (não ativado no app).',
  },
  {
    format: 'App Open',
    angolaRangeUsd: '$0.40 – $1.50',
    usaRangeUsd: '$5.00 – $15.00',
    notesPt: 'Descartado por degradar arranque rápido em Android.',
  },
];

export interface PlanMatrixEntry {
  id: 'free' | 'pro' | 'team' | 'enterprise' | 'owner';
  name: string;
  priceLabel: string;
  aiCallsLabel: string;
  analysesLabel: string;
  projectsLabel: string;
  exportLabel: string;
  extras: string;
  adsPolicy: string;
}

export const TRANSPARENT_PLANS_MATRIX: PlanMatrixEntry[] = [
  {
    id: 'free',
    name: 'Free',
    priceLabel: '$0 / mês',
    aiCallsLabel: '10 chamadas IA/dia',
    analysesLabel: '3 análises/dia (≤10 MB)',
    projectsLabel: 'Até 3 projetos',
    exportLabel: 'Backup JSON (nunca bloqueado)',
    extras: 'Histórico 7 dias',
    adsPolicy: 'Zero anúncios (conceito Rewarded opcional planeado)',
  },
  {
    id: 'pro',
    name: 'Pro',
    priceLabel: '$9.99 / mês',
    aiCallsLabel: 'IA ilimitada (fair use)',
    analysesLabel: '50 análises/dia (≤50 MB)',
    projectsLabel: 'Projetos ilimitados',
    exportLabel: 'JSON + PDF + MD',
    extras: 'Sync cloud + suporte prioritário',
    adsPolicy: 'Zero anúncios garantido',
  },
  {
    id: 'team',
    name: 'Team',
    priceLabel: '$29.99 / mês',
    aiCallsLabel: 'Pool partilhado',
    analysesLabel: 'Análises alargadas',
    projectsLabel: 'Projetos partilhados (5 membros)',
    exportLabel: 'JSON + PDF + MD + Auditoria',
    extras: 'Permissões por membro e log',
    adsPolicy: 'Zero anúncios garantido',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceLabel: 'Sob medida',
    aiCallsLabel: 'Dedicado / SLA',
    analysesLabel: 'Personalizado',
    projectsLabel: 'Multi-equipa isolada',
    exportLabel: 'Exportação total e compliance',
    extras: 'Apoio de integração dedicada',
    adsPolicy: 'Zero anúncios garantido',
  },
  {
    id: 'owner',
    name: 'Owner',
    priceLabel: '$0 (interno)',
    aiCallsLabel: 'Acesso total',
    analysesLabel: 'Acesso total',
    projectsLabel: 'Ilimitado',
    exportLabel: 'Exportação total',
    extras: 'Acesso completo à plataforma',
    adsPolicy: 'Zero anúncios garantido',
  },
];
