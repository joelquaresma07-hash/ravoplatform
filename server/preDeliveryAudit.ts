import type { SourceFile } from './types.ts';

export interface AuditFinding {
  id: string;
  category: 'segredos' | 'zero_ads' | 'android' | 'estrutura' | 'seguranca' | 'portabilidade';
  severity: 'critico' | 'aviso' | 'info' | 'ok';
  title: string;
  detail: string;
  file?: string;
  line?: number;
  recommendation: string;
}

export interface PreDeliveryAuditReport {
  generatedAt: string;
  overallStatus: 'aprovado' | 'atencao' | 'bloqueado';
  summary: string;
  score: {
    passed: number;
    warnings: number;
    critical: number;
    total: number;
  };
  zeroAdsCompliant: boolean;
  secretsClean: boolean;
  findings: AuditFinding[];
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Chave Gemini / Google API', regex: /AIza[0-9A-Za-z\-_]{25,}/ },
  { label: 'Chave OpenAI / Sk Token', regex: /\bsk-[a-zA-Z0-9]{20,}/ },
  { label: 'Token GitHub', regex: /\bgh[pousr]_[A-Za-z0-9]{25,}/ },
  { label: 'Chave Privada PEM', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: 'Password hardcoded', regex: /\b(?:password|senha|secret)\s*[:=]\s*["'][^"']{6,}["']/i },
];

const AD_TRACKER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Google AdSense / DoubleClick', regex: /googlesyndication\.com|doubleclick\.net|adsbygoogle/i },
  { label: 'Google Analytics / Tag Manager', regex: /googletagmanager\.com|google-analytics\.com|gtag\(/i },
  { label: 'Meta Pixel / Facebook SDK', regex: /connect\.facebook\.net|fbq\(/i },
  { label: 'AdMob / Unity Ads / AppLovin', regex: /admob|unityads|applovin|ironsource/i },
  { label: 'Tracker genérico (Hotjar / Mixpanel)', regex: /static\.hotjar\.com|cdn\.mxpnl\.com/i },
];

export function runPreDeliveryAudit(files: SourceFile[]): PreDeliveryAuditReport {
  const findings: AuditFinding[] = [];
  let seq = 1;
  const push = (f: Omit<AuditFinding, 'id'>) => findings.push({ id: `aud_${seq++}`, ...f });

  // 1. Secret scanner
  let secretHits = 0;
  for (const file of files) {
    const lines = file.content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(line)) {
          secretHits += 1;
          push({
            category: 'segredos',
            severity: 'critico',
            title: `Possível segredo exposto: ${pat.label}`,
            detail: `Padrão sensível detetado em ${file.path} (linha ${i + 1}).`,
            file: file.path,
            line: i + 1,
            recommendation: 'Remover imediatamente do código-fonte e mover para o Cofre AES-256-GCM ou variável de ambiente.',
          });
        }
      }
    }
  }
  if (secretHits === 0) {
    push({
      category: 'segredos',
      severity: 'ok',
      title: 'Nenhum segredo exposto detetado',
      detail: `${files.length} ficheiro(s) analisados sem chaves ou tokens em texto simples.`,
      recommendation: 'Continuar a usar variáveis de ambiente no servidor.',
    });
  }

  // 2. Zero-Ads & tracker scanner
  let adHits = 0;
  const isStrictAdSdk = (label: string) => /AdSense|DoubleClick|AdMob|Unity Ads|AppLovin/i.test(label);
  for (const file of files) {
    const lines = file.content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pat of AD_TRACKER_PATTERNS) {
        if (pat.regex.test(line)) {
          adHits += 1;
          const strictAd = isStrictAdSdk(pat.label);
          push({
            category: 'zero_ads',
            severity: strictAd ? 'critico' : 'aviso',
            title: strictAd
              ? `Anúncio bloqueante detetado: ${pat.label}`
              : `SDK de rastreador/telemetria detetado: ${pat.label}`,
            detail: `Referência encontrada em ${file.path} (linha ${i + 1}).`,
            file: file.path,
            line: i + 1,
            recommendation: strictAd
              ? 'Remover imediatamente SDKs de publicidade: a política Zero-Ads bloqueia promoção para Produção.'
              : 'Remover rastreadores de terceiros para manter uma experiência limpa e sem interrupções.',
          });
        }
      }
    }
  }
  if (adHits === 0) {
    push({
      category: 'zero_ads',
      severity: 'ok',
      title: 'Conformidade Zero-Ads validada',
      detail: 'Nenhum script de publicidade, pixel ou rastreador detetado.',
      recommendation: 'Manter a política Zero-Ads nas próximas versões.',
    });
  }

  // 3. XSS / unsafe code patterns
  let xssHits = 0;
  for (const file of files) {
    if (/\.(html|js|jsx|ts|tsx)$/i.test(file.path)) {
      if (/\beval\s*\(|new\s+Function\s*\(/.test(file.content)) {
        xssHits += 1;
        push({
          category: 'seguranca',
          severity: 'critico',
          title: 'Execução dinâmica insegura (eval/Function)',
          detail: `Uso de eval() ou new Function() encontrado em ${file.path}.`,
          file: file.path,
          recommendation: 'Substituir por lógica estruturada segura e JSON.parse quando aplicável.',
        });
      }
      if (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(file.content)) {
        xssHits += 1;
        push({
          category: 'seguranca',
          severity: 'aviso',
          title: 'Atribuição direta a innerHTML detetada',
          detail: `Encontrada em ${file.path}; pode gerar XSS se receber texto do utilizador.`,
          file: file.path,
          recommendation: 'Usar textContent ou renderização declarativa segura.',
        });
      }
    }
  }
  if (xssHits === 0) {
    push({
      category: 'seguranca',
      severity: 'ok',
      title: 'Sem padrões de injeção/eval detetados',
      detail: 'Código livre de eval() e atribuições perigosas detetadas pela análise estática.',
      recommendation: 'Manter validação de entradas em todas as rotas.',
    });
  }

  // 4. Android & PWA readiness
  const htmlFile = files.find((f) => f.path === 'index.html' || f.path.endsWith('.html'));
  if (htmlFile) {
    const hasViewport = /name=["']viewport["']/i.test(htmlFile.content);
    const hasLangPt = /lang=["']pt/i.test(htmlFile.content);
    push({
      category: 'android',
      severity: hasViewport ? 'ok' : 'aviso',
      title: hasViewport ? 'Viewport móvel configurado' : 'Meta viewport ausente',
      detail: hasViewport
        ? `${htmlFile.path} inclui configuração de ecrã para Android.`
        : `${htmlFile.path} não declara <meta name="viewport"> para telemóveis.`,
      file: htmlFile.path,
      recommendation: hasViewport
        ? 'Validar botões com área mínima de 44px.'
        : 'Adicionar <meta name="viewport" content="width=device-width, initial-scale=1.0" />.',
    });
    push({
      category: 'estrutura',
      severity: hasLangPt ? 'ok' : 'info',
      title: hasLangPt ? 'Idioma português declarado' : 'Idioma HTML não especificado',
      detail: hasLangPt ? 'Atributo lang="pt" detetado.' : 'Recomendado definir <html lang="pt">.',
      file: htmlFile.path,
      recommendation: 'Assegurar acessibilidade e leitores de ecrã em português.',
    });
  }

  // 5. package.json integrity & portability
  const pkgFile = files.find((f) => f.path === 'package.json');
  if (pkgFile) {
    try {
      JSON.parse(pkgFile.content);
      push({
        category: 'portabilidade',
        severity: 'ok',
        title: 'package.json válido',
        detail: 'Ficheiro de manifesto Node.js válido e legível.',
        file: pkgFile.path,
        recommendation: 'Garantir scripts de teste definidos.',
      });
    } catch {
      push({
        category: 'portabilidade',
        severity: 'critico',
        title: 'package.json com JSON inválido',
        detail: 'Não foi possível interpretar package.json.',
        file: pkgFile.path,
        recommendation: 'Corrigir vírgulas ou aspas antes de gerar entrega.',
      });
    }
  }

  const hasTests = files.some((f) => /(?:^|\/)(?:test.*\.js|.*\.test\.js|test_.*\.py)$/i.test(f.path));
  push({
    category: 'estrutura',
    severity: hasTests ? 'ok' : 'aviso',
    title: hasTests ? 'Testes automatizados presentes' : 'Sem ficheiro de testes detetado',
    detail: hasTests
      ? 'O projeto contém testes prontos para execução no sandbox isolado.'
      : 'Nenhum ficheiro test.js, *.test.js ou test_*.py encontrado.',
    recommendation: hasTests
      ? 'Executar antes de empacotar ZIP final.'
      : 'Adicionar testes com node:assert ou unittest.',
  });

  const critical = findings.filter((f) => f.severity === 'critico').length;
  const warnings = findings.filter((f) => f.severity === 'aviso').length;
  const passed = findings.filter((f) => f.severity === 'ok').length;
  const overallStatus: PreDeliveryAuditReport['overallStatus'] =
    critical > 0 ? 'bloqueado' : warnings > 0 ? 'atencao' : 'aprovado';

  return {
    generatedAt: new Date().toISOString(),
    overallStatus,
    summary:
      overallStatus === 'aprovado'
        ? 'Auditoria pré-entrega aprovada sem falhas críticas nem trackers de anúncios.'
        : overallStatus === 'bloqueado'
          ? `${critical} problema(s) crítico(s) detetado(s). Corrija antes de distribuir.`
          : `Sem bloqueios críticos, mas existem ${warnings} aviso(s) recomendados para revisão.`,
    score: {
      passed,
      warnings,
      critical,
      total: findings.length,
    },
    zeroAdsCompliant: adHits === 0,
    secretsClean: secretHits === 0,
    findings,
  };
}
