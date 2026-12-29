export interface GameModuleSpec {
  id: string;
  order: number;
  name: string;
  layer: 'Fundacao' | 'Core' | 'Narrativa & IA' | 'Producao' | 'Entrega';
  status: 'implementado' | 'em_desenvolvimento' | 'planeado' | 'mock_prototipo';
  description: string;
  deliverables: string[];
}

export interface ReferenceGameSpec {
  id: string;
  title: string;
  genre: string;
  pillars: string[];
  originalTwist: string;
  recommendedEngine: string;
  maturityGoal: string;
}

export interface MaturityEvaluation {
  level: string;
  label: string;
  verifiedInRavo: boolean;
  hardenedRuleApplied: boolean;
  summary: string;
  checklist: Array<{ item: string; met: boolean; note: string }>;
  nextSteps: string[];
}

export interface ReverseAuditReport {
  subject: string;
  authorized: boolean;
  generatedAt: string;
  sections: Array<{
    title: string;
    status: 'aprovado' | 'aviso' | 'critico';
    findings: string[];
  }>;
  summary: string;
}

const GAME_MODULES: GameModuleSpec[] = [
  { id: 'm01', order: 1, name: 'Visão & GDD Vivo', layer: 'Fundacao', status: 'implementado', description: 'Decomposição de ideias originais em loop principal, pilares e riscos.', deliverables: ['GDD estruturado', 'Critérios MVP'] },
  { id: 'm02', order: 2, name: 'Arquitetura & Motor', layer: 'Fundacao', status: 'implementado', description: 'Recomendação honesta entre HTML5/PWA, Godot 4, Unity e Unreal.', deliverables: ['Matriz de motor', 'Starter scaffold'] },
  { id: 'm03', order: 3, name: 'Sistemas Core', layer: 'Core', status: 'implementado', description: 'Controlos toque/teclado, estado determinístico e regras base.', deliverables: ['sim.js', 'test.js'] },
  { id: 'm04', order: 4, name: 'Economia & Balanceamento', layer: 'Core', status: 'implementado', description: 'Recursos, progressão e validação determinística no sandbox.', deliverables: ['Curvas de custo', 'Testes unitários'] },
  { id: 'm05', order: 5, name: 'IA de NPCs (RAVO LIFE)', layer: 'Narrativa & IA', status: 'implementado', description: 'Simulação determinística de 5 agentes com rotinas, humor e confiança.', deliverables: ['Snapshot JSON', 'Histórico de ações'] },
  { id: 'm06', order: 6, name: 'Missões Ramificadas (RAVO QUEST)', layer: 'Narrativa & IA', status: 'implementado', description: 'Grafo de escolhas com impacto direto nos agentes e estado do mundo.', deliverables: ['Grafo de quests', 'Export Node test'] },
  { id: 'm07', order: 7, name: 'Prototipagem Vertical 6×6', layer: 'Core', status: 'implementado', description: 'Mapa procedural com semente, território, combate e diplomacia jogável.', deliverables: ['Tabuleiro jogável', 'Suite de testes'] },
  { id: 'm08', order: 8, name: 'Pipeline de Áudio & Voz PT', layer: 'Producao', status: 'em_desenvolvimento', description: 'Comandos em português e base para efeitos sonoros procedurais.', deliverables: ['STT/TTS navegador', 'Eventos de áudio'] },
  { id: 'm09', order: 9, name: 'Arte & Assets Originais', layer: 'Producao', status: 'planeado', description: 'Direção de arte própria sem cópia de IP de terceiros.', deliverables: ['Guia visual', 'Sprite sheets'] },
  { id: 'm10', order: 10, name: 'Performance Android 60 FPS', layer: 'Producao', status: 'em_desenvolvimento', description: 'Orçamento de memória, toque >=44px e perfil de baixo consumo.', deliverables: ['Perfil mobile', 'Verificação viewport'] },
  { id: 'm11', order: 11, name: 'Auditoria Reverse Autorizada', layer: 'Producao', status: 'implementado', description: 'Análise ética em 6 relatórios apenas para projetos próprios/autorizados.', deliverables: ['6 relatórios estruturados'] },
  { id: 'm12', order: 12, name: 'Multiplayer & Sync', layer: 'Producao', status: 'planeado', description: 'Arquitetura autoritativa de servidor para sessões partilhadas.', deliverables: ['Contrato WS', 'Regras anti-cheat'] },
  { id: 'm13', order: 13, name: 'QA Automatizado & Regressão', layer: 'Entrega', status: 'implementado', description: 'Execução real no runner isolado com diagnóstico em português.', deliverables: ['RunRecord', 'diagnosisPt'] },
  { id: 'm14', order: 14, name: 'Exportação Aberta (Zero Lock-in)', layer: 'Entrega', status: 'implementado', description: 'ZIP portátil com código, MANIFEST.json e projeto Godot 4 starter.', deliverables: ['project.godot', 'ZIP completo'] },
  { id: 'm15', order: 15, name: 'Empacotamento Android APK', layer: 'Entrega', status: 'em_desenvolvimento', description: 'Geração de Capacitor + workflow GitHub Actions para compilar APK fora do browser.', deliverables: ['capacitor.config.json', 'android-apk.yml'] },
  { id: 'm16', order: 16, name: 'Streaming GPU Unity/Unreal', layer: 'Entrega', status: 'mock_prototipo', description: 'Bridge de comandos em português pronta; streaming de vídeo GPU exige VM dedicada.', deliverables: ['Protocolo de comandos', 'Confirmação de custo'] },
];

const REFERENCE_GAMES: ReferenceGameSpec[] = [
  { id: 'ref1', title: 'Estratégia em Turnos Clássica', genre: '4X / Tática', pillars: ['Exploração', 'Gestão', 'Diplomacia'], originalTwist: 'Mapa 6×6 determinístico rápido para sessões de 3 min no telemóvel.', recommendedEngine: 'HTML5 / Godot 4', maturityGoal: 'L3' },
  { id: 'ref2', title: 'Defesa de Território', genre: 'Tower Defense', pillars: ['Posicionamento', 'Sinergias', 'Ondas'], originalTwist: 'Energia dinâmica que muda rotas a cada ciclo climático.', recommendedEngine: 'Godot 4 / HTML5', maturityGoal: 'L3' },
  { id: 'ref3', title: 'Sobrevivência & Crafting', genre: 'Survival', pillars: ['Escassez', 'Base', 'Ciclo dia/noite'], originalTwist: 'Abrigo comunitário guiado pelos agentes RAVO LIFE.', recommendedEngine: 'Godot 4 / Unity', maturityGoal: 'L2' },
  { id: 'ref4', title: 'RPG Narrativo Ramificado', genre: 'RPG', pillars: ['Escolhas', 'Facções', 'Consequências'], originalTwist: 'Memória persistente de reputação entre NPCs interligados.', recommendedEngine: 'Godot 4 / HTML5', maturityGoal: 'L3' },
  { id: 'ref5', title: 'Puzzle Lógico Progressivo', genre: 'Puzzle', pillars: ['Clareza', 'Curva justa', 'Feedback imediato'], originalTwist: 'Níveis gerados por seed verificáveis matematicamente.', recommendedEngine: 'HTML5 / PWA', maturityGoal: 'L4' },
  { id: 'ref6', title: 'Roguelike de Ação 2D', genre: 'Roguelike', pillars: ['Runs curtas', 'Risco/recompensa', 'Variedade'], originalTwist: 'Contratos modulares escolhidos antes de cada descida.', recommendedEngine: 'Godot 4', maturityGoal: 'L2' },
  { id: 'ref7', title: 'Simulação de Gestão Urbana', genre: 'Tycoon / City', pillars: ['Cadeias produtivas', 'Bem-estar', 'Orçamento'], originalTwist: 'Foco em cidades lusófonas com desafios reais de mobilidade e energia.', recommendedEngine: 'Unity / Godot 4', maturityGoal: 'L2' },
  { id: 'ref8', title: 'Aventura 3D Exploratória', genre: '3D Action', pillars: ['Atmosfera', 'Descoberta', 'Mobilidade'], originalTwist: 'Protótipo leve focado em estética low-poly limpa para Android.', recommendedEngine: 'Unreal / Unity', maturityGoal: 'L1' },
];

const CREATION_FLOW = [
  '1. Definir ideia original em português (sem copiar IP protegida)',
  '2. Decompor pilares, core loop e riscos de escala',
  '3. Selecionar motor com base em alvo real (PWA, Godot, Unity, Unreal)',
  '4. Gerar protótipo vertical verificável no sandbox',
  '5. Modelar agentes NPC e economia determinística',
  '6. Construir grafo de missões e escolhas com impacto real',
  '7. Executar testes automatizados no runner isolado',
  '8. Validar ergonomia de toque (Android >= 44px)',
  '9. Auditar Zero-Ads, segredos e licenças',
  '10. Gerar documentação viva e snapshot seguro',
  '11. Exportar projeto portátil (ZIP / Godot / Capacitor)',
  '12. Compilar e validar em dispositivo real (L4–L6 fora do browser)',
];

const ENGINES = [
  {
    id: 'html5',
    name: 'HTML5 / Canvas / PWA',
    bestFor: '2D, estratégia em turnos, puzzles, jogos leves instantâneos no Android e PC.',
    androidExport: 'PWA imediata ou Capacitor APK via GitHub Actions.',
    localRequirement: 'Nenhum SDK pesado necessário.',
    honestyNote: 'Totalmente executável e testável dentro do RAVO STUDIO.',
  },
  {
    id: 'godot4',
    name: 'Godot 4 (GDScript)',
    bestFor: '2D e 3D leve indie, código aberto, zero royalties e exportação simples.',
    androidExport: 'Export templates Godot 4 no PC local ou CI.',
    localRequirement: 'Godot 4.x instalado para compilar binário final.',
    honestyNote: 'O RAVO gera scaffold project.godot real; validação de execução ocorre no Godot local (L1 até validar externamente).',
  },
  {
    id: 'unity',
    name: 'Unity (C#)',
    bestFor: 'Mobile 3D comercial, gestão complexa, ecossistema maduro de assets.',
    androidExport: 'Unity Build Pipeline + Android SDK/NDK.',
    localRequirement: 'Unity Editor + licença válida no PC ou estação GPU.',
    honestyNote: 'Apenas bridge de planeamento/comandos aqui; build nativo exige estação externa.',
  },
  {
    id: 'unreal',
    name: 'Unreal Engine 5',
    bestFor: 'Gráficos 3D de alta fidelidade para PC e consolas.',
    androidExport: 'Possível para topos de gama com Android NDK.',
    localRequirement: 'Estação GPU dedicada de alto desempenho.',
    honestyNote: 'Inviável compilar em browser; o RAVO atua como arquiteto e controlador remoto.',
  },
];

export function getGameEcosystemOverview() {
  return {
    modules: GAME_MODULES,
    referenceGames: REFERENCE_GAMES,
    creationFlow: CREATION_FLOW,
    engines: ENGINES,
  };
}

export function evaluateGameMaturity(params: {
  engine: 'html5' | 'godot4' | 'unity' | 'unreal';
  hasDesignDoc: boolean;
  hasRunnableCode: boolean;
  hasPassingTests: boolean;
  testedOnRealAndroid: boolean;
  hasZeroAdsAudit: boolean;
  hasExternalBuildVerified: boolean;
}): MaturityEvaluation {
  const isNativeEngine = params.engine !== 'html5';
  const checklist = [
    { item: 'Visão & GDD estruturado', met: params.hasDesignDoc, note: 'Base conceptual definida (L0).' },
    { item: 'Código ou scaffold estrutural', met: params.hasRunnableCode, note: 'Ficheiros presentes no workspace (L1).' },
    { item: 'Testes automatizados a passar', met: params.hasPassingTests, note: 'Asserções reais executadas com exitCode 0 (L2).' },
    { item: 'Auditoria Zero-Ads & Segredos', met: params.hasZeroAdsAudit, note: 'Verificação estática RAVO SHIELD aprovada (L3).' },
    { item: 'Build nativo verificado externamente', met: params.hasExternalBuildVerified, note: 'Necessário acima de L1 para Godot/Unity/Unreal.' },
    { item: 'Testado em dispositivo Android real', met: params.testedOnRealAndroid, note: 'Requisito para L4+.' },
  ];

  let level = 'L0';
  let label = 'Conceito / GDD';
  let hardenedRuleApplied = false;

  if (params.hasRunnableCode) {
    level = 'L1';
    label = 'Scaffold / Estrutura Inicial';
  }
  if (isNativeEngine && !params.hasExternalBuildVerified) {
    // Hardened L1 rule: native engines cannot claim L2+ without external verification
    hardenedRuleApplied = true;
  } else {
    if (params.hasRunnableCode && params.hasPassingTests) {
      level = 'L2';
      label = 'Protótipo Testável Local';
    }
    if (params.hasRunnableCode && params.hasPassingTests && params.hasZeroAdsAudit) {
      level = 'L3';
      label = 'Vertical Slice Auditado';
    }
    if (
      params.hasRunnableCode &&
      params.hasPassingTests &&
      params.hasZeroAdsAudit &&
      params.testedOnRealAndroid
    ) {
      level = 'L4';
      label = 'Beta Validado em Dispositivo Real';
    }
  }

  const nextSteps: string[] = [];
  if (!params.hasDesignDoc) nextSteps.push('Documentar loop principal e critérios MVP.');
  if (!params.hasRunnableCode) nextSteps.push('Gerar starter do projeto no workspace.');
  if (!params.hasPassingTests) nextSteps.push('Escrever e executar testes automatizados.');
  if (!params.hasZeroAdsAudit) nextSteps.push('Correr Auditoria Pré-Entrega Zero-Ads.');
  if (isNativeEngine && !params.hasExternalBuildVerified) {
    nextSteps.push(`Abrir e compilar no ${params.engine.toUpperCase()} local para desbloquear L2+.`);
  }
  if (!params.testedOnRealAndroid) nextSteps.push('Validar toque e desempenho num telemóvel Android real.');

  return {
    level,
    label,
    verifiedInRavo: !isNativeEngine && params.hasPassingTests,
    hardenedRuleApplied,
    summary: hardenedRuleApplied
      ? `Regra de rigor aplicada: projetos ${params.engine.toUpperCase()} permanecem limitados a ${level} até validação externa real do motor.`
      : `Maturidade atual avaliada em ${level} (${label}).`,
    checklist,
    nextSteps: nextSteps.length > 0 ? nextSteps : ['Preparar distribuição e monitorizar feedback real.'],
  };
}

export function recommendEngine(params: {
  dimension: '2d' | '3d';
  priority: 'rapidez' | 'qualidade' | 'open_source';
  mobileFirst: boolean;
}): { engineId: string; name: string; reason: string; alternatives: string[] } {
  if (params.dimension === '2d' && params.priority === 'rapidez') {
    return {
      engineId: 'html5',
      name: 'HTML5 / Canvas / PWA',
      reason: 'Arranque imediato no browser e Android sem SDKs pesados, com testes diretos no RAVO.',
      alternatives: ['Godot 4 (se quiser física 2D nativa avançada)'],
    };
  }
  if (params.priority === 'open_source' || (params.dimension === '2d' && !params.mobileFirst)) {
    return {
      engineId: 'godot4',
      name: 'Godot 4 (GDScript)',
      reason: '100% open source, zero royalties, leve para PC e excelente suporte 2D/3D indie.',
      alternatives: ['HTML5 / PWA', 'Unity'],
    };
  }
  if (params.dimension === '3d' && params.priority === 'qualidade' && !params.mobileFirst) {
    return {
      engineId: 'unreal',
      name: 'Unreal Engine 5',
      reason: 'Máxima fidelidade visual 3D para PC/consolas (requer estação GPU dedicada).',
      alternatives: ['Unity', 'Godot 4'],
    };
  }
  return {
    engineId: 'unity',
    name: 'Unity (C#)',
    reason: 'Equilíbrio sólido para 3D mobile/Android com vasto ecossistema de ferramentas.',
    alternatives: ['Godot 4', 'HTML5 / PWA'],
  };
}

export function buildGodot4StarterFiles(projectName: string): Array<{ path: string; content: string }> {
  const safeName = projectName.trim() || 'Jogo RAVO';
  return [
    {
      path: 'godot4/project.godot',
      content: `; Engine configuration file created by RAVO STUDIO\nconfig_version=5\n\n[application]\nconfig/name="${safeName.replace(/"/g, '')}"\nrun/main_scene="res://scenes/Main.tscn"\nconfig/features=PackedStringArray("4.3", "Mobile")\n\n[display]\nwindow/size/viewport_width=1280\nwindow/size/viewport_height=720\nwindow/stretch/mode="canvas_items"\n`,
    },
    {
      path: 'godot4/scenes/Main.tscn',
      content: `[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://scripts/main.gd" id="1_main"]\n\n[node name="Main" type="Node2D"]\nscript = ExtResource("1_main")\n`,
    },
    {
      path: 'godot4/scripts/main.gd',
      content: `extends Node2D\n\nvar pontuacao: int = 0\n\nfunc _ready() -> void:\n\tprint("RAVO Godot 4 Starter pronto: ${safeName.replace(/"/g, '')}")\n\nfunc adicionar_pontos(valor: int) -> void:\n\tpontuacao += valor\n\tprint("Pontuacao atual: ", pontuacao)\n`,
    },
    {
      path: 'godot4/README_GODOT.md',
      content: `# ${safeName} — Godot 4 Starter\n\n1. Abra o Godot 4.3+ no seu PC.\n2. Clique em **Import** e selecione \`godot4/project.godot\`.\n3. Execute a cena principal (\`Main.tscn\`).\n\n> Nota honesta: este scaffold foi gerado pelo RAVO STUDIO e deve ser validado no editor Godot local (nível L1 até validação externa).\n`,
    },
  ];
}

export function decomposeGameIdeaOffline(idea: string, scope: 'prototipo' | 'indie' | 'ambicioso') {
  return {
    title: idea.slice(0, 60) || 'Novo Projeto de Jogo',
    elevatorPitch: `Experiência original estruturada a partir de: "${idea}". Foco em identidade própria sem cópia de IP de terceiros.`,
    coreLoop: [
      'Explorar situação ou desafio curto (1–3 min)',
      'Tomar decisão tática com recursos limitados',
      'Receber feedback claro e evolução persistente',
    ],
    recommendedEngine: scope === 'prototipo' ? 'HTML5 / PWA' : scope === 'indie' ? 'Godot 4' : 'Unity / Godot 4',
    engineReason:
      scope === 'prototipo'
        ? 'Permite testar mecânicas imediatamente no telemóvel Android e desktop.'
        : 'Oferece base modular open source ou escalável mantendo portabilidade.',
    mvpModules: [
      { name: 'Core Loop Jogável', priority: 'P0' as const, description: 'Regras principais e vitória/derrota claras.' },
      { name: 'Interface Toque Android', priority: 'P0' as const, description: 'Controlos responsivos >= 44px.' },
      { name: 'Testes Determinísticos', priority: 'P1' as const, description: 'Verificação automática de regras no sandbox.' },
      { name: 'Narrativa & NPCs', priority: 'P2' as const, description: 'Integração opcional com RAVO LIFE/QUEST.' },
    ],
    risks: [
      'Escopo excessivo no primeiro ciclo — valide primeiro um vertical slice jogável.',
      'Modo offline ativo: use IA Gemini para GDD detalhado personalizado.',
    ],
    firstPlayableMilestone: 'Tabuleiro ou arena mínima jogável em 1 ecrã com pontuação, reinício e 3 testes automáticos.',
  };
}

export function runAuthorizedReverseAudit(params: {
  subject: string;
  authorized: boolean;
  fileNames: string[];
}): ReverseAuditReport {
  if (!params.authorized) {
    throw new Error('É obrigatório confirmar propriedade ou autorização explícita antes da auditoria.');
  }
  const count = params.fileNames.length;
  const hasTests = params.fileNames.some((f) => /test/i.test(f));
  const hasReadme = params.fileNames.some((f) => /readme/i.test(f));
  const hasManifest = params.fileNames.some((f) => /manifest|package\.json/i.test(f));

  return {
    subject: params.subject,
    authorized: true,
    generatedAt: new Date().toISOString(),
    sections: [
      {
        title: '1. Arquitetura & Dependências',
        status: count > 0 ? 'aprovado' : 'aviso',
        findings: [
          `Total de ficheiros inventariados: ${count}.`,
          hasManifest ? 'Manifesto de projeto encontrado.' : 'Sem package.json/manifest.json identificado.',
        ],
      },
      {
        title: '2. Manutenibilidade & Qualidade',
        status: hasTests ? 'aprovado' : 'aviso',
        findings: [
          hasTests ? 'Suite de testes identificada no inventário.' : 'Ausência de testes automatizados detetados.',
          hasReadme ? 'Documentação base presente.' : 'Recomenda-se criar README.md em português.',
        ],
      },
      {
        title: '3. Segurança & Privacidade',
        status: 'aprovado',
        findings: [
          'Análise executada apenas sobre metadados e código autorizado pelo proprietário.',
          'Recomenda-se complementar com a Auditoria Pré-Entrega Zero-Ads.',
        ],
      },
      {
        title: '4. Desempenho & Portabilidade',
        status: 'aprovado',
        findings: ['Verifique ausência de bibliotecas nativas bloqueadoras para portabilidade Android/PC.'],
      },
      {
        title: '5. Experiência Android & Acessibilidade',
        status: 'aviso',
        findings: ['Validar manualmente alvos de toque >= 44px e contraste WCAG AA no dispositivo alvo.'],
      },
      {
        title: '6. Plano de Modernização Seguro',
        status: 'aprovado',
        findings: [
          'Criar snapshot antes de qualquer refatoração.',
          'Documentar decisões técnicas na Memória do Projeto.',
        ],
      },
    ],
    summary: `Auditoria ética concluída em 6 relatórios para "${params.subject}" (${count} ficheiros).`,
  };
}
