export interface GlossaryTerm {
  en: string;
  pt: string;
  note: string;
}

export const OFFLINE_TECH_GLOSSARY: GlossaryTerm[] = [
  { en: 'SyntaxError', pt: 'Erro de sintaxe', note: 'Chaveta, parêntese, vírgula ou palavra-chave mal escrita.' },
  { en: 'TypeError', pt: 'Erro de tipo', note: 'Tentativa de aceder a propriedade de null/undefined ou chamar algo que não é função.' },
  { en: 'ReferenceError', pt: 'Erro de referência', note: 'Variável ou função usada antes de ser declarada ou importada.' },
  { en: 'Permission denied / EACCES', pt: 'Permissão negada', note: 'Falta autorização de leitura/escrita no ficheiro ou porta.' },
  { en: 'EADDRINUSE', pt: 'Porta já ocupada', note: 'Outro processo já está a escutar na mesma porta.' },
  { en: 'ENOENT', pt: 'Ficheiro ou pasta não encontrado', note: 'Verifique o caminho relativo e se o ficheiro existe no workspace.' },
  { en: 'CORS policy', pt: 'Política de origem cruzada', note: 'O navegador bloqueou um pedido entre domínios diferentes.' },
  { en: 'Snapshot / Rollback', pt: 'Ponto de restauro / Reverter', note: 'Cópia segura do código que permite voltar atrás após falha.' },
  { en: 'Core loop', pt: 'Ciclo principal do jogo', note: 'Ação → feedback → recompensa → próxima decisão que mantém o jogador ativo.' },
  { en: 'Seed (determinism)', pt: 'Semente determinística', note: 'Mesmo número inicial gera exatamente o mesmo mapa/estado em qualquer teste.' },
  { en: 'Rate limit (429)', pt: 'Limite de pedidos atingido', note: 'Aguarde alguns segundos ou reduza a frequência de chamadas à API.' },
  { en: 'Conflict (409)', pt: 'Conflito / Bloqueio de regra', note: 'No RAVO, pode indicar bloqueio de segurança ou Zero-Ads ao promover para Produção.' },
  { en: 'Zero-Ads', pt: 'Sem anúncios / Anti-interrupção', note: 'Política do RAVO: zero SDKs de publicidade ou popups intrusivos.' },
  { en: 'Build / Artifact', pt: 'Compilação / Artefacto', note: 'Pacote pronto a executar ou publicar (web dist, ZIP ou APK/AAB).' },
  { en: 'PWA', pt: 'App Web Progressiva', note: 'Site instalável no Android/PC com cache e suporte offline.' },
  { en: 'Environment (DEV/TEST/PROD)', pt: 'Ambiente de execução', note: 'Desenvolvimento (ciano), Testes (âmbar) e Produção (verde controlado).' },
];
