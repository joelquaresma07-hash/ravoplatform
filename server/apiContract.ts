export function getApiContract() {
  return {
    name: 'RAVO STUDIO API',
    version: '4.1.0',
    policy: 'Zero-Ads · Português · Sem Lock-in',
    basePath: '/api',
    auth: {
      scheme: 'Bearer JWT',
      endpoints: [
        'POST /api/auth/register',
        'POST /api/auth/login',
        'POST /api/auth/demo',
        'GET /api/auth/me',
      ],
    },
    environments: ['desenvolvimento', 'testes', 'producao'],
    permissions: ['auto', 'ask', 'deny'],
    permissionActions: ['readFiles', 'writeCode', 'runTests', 'deleteFiles', 'promoteProd'],
    endpoints: [
      { group: 'Projetos & Backup', routes: ['GET /api/projects', 'POST /api/projects', 'GET /api/projects/:id', 'PATCH /api/projects/:id', 'DELETE /api/projects/:id', 'GET /api/projects/:id/backup', 'POST /api/projects/import-backup'] },
      { group: 'Tarefas & Memória Offline', routes: ['GET /api/projects/:id/tasks', 'POST /api/projects/:id/tasks', 'GET /api/projects/:id/memories', 'POST /api/projects/:id/memories/sync', 'GET /api/projects/:id/memory/pdf', 'GET /api/dossier/pdf'] },
      { group: 'Código, Snapshots & Runner', routes: ['GET /api/projects/:id/files/source', 'PUT /api/projects/:id/files/source', 'POST /api/projects/:id/run', 'GET /api/projects/:id/snapshots', 'POST /api/projects/:id/snapshots/:snapshotId/revert'] },
      { group: 'Autopilot & Assistente Persistente', routes: ['POST /api/projects/:id/autopilot/start', 'POST /api/projects/:id/autopilot/:runId/approve', 'POST /api/projects/:id/autopilot/:runId/stop', 'GET /api/assistant/messages', 'POST /api/assistant/chat', 'DELETE /api/assistant/messages', 'POST /api/assistant/translate', 'POST /api/voice/interpret'] },
      { group: 'Game Lab & Test Lab', routes: ['GET /api/gamelab/ecosystem', 'POST /api/projects/:id/gamelab/test-suite', 'POST /api/projects/:id/gamelab/godot-starter'] },
      { group: 'Auditoria, Zero-Ads & Entrega', routes: ['POST /api/projects/:id/audit', 'POST /api/projects/:id/builds', 'POST /api/projects/:id/deliveries', 'GET /api/projects/:id/deliveries/:deliveryId/zip', 'POST /api/projects/:id/android-package', 'GET /api/projects/:id/android-package/zip'] },
      { group: 'Segurança & Estado', routes: ['GET /api/security/status', 'GET /api/security/secrets', 'POST /api/security/secrets', 'GET /api/security/audit', 'GET /api/capabilities', 'GET /api/contract'] },
    ],
    mobileIntegrationGuide: [
      'Definir EXPO_PUBLIC_RAVO_API_URL apontando para a URL HTTPS deste servidor.',
      'Guardar o JWT no SecureStore (não no AsyncStorage em texto simples).',
      'Usar POST /api/projects/:id/memories/sync com clientTempId para sincronização idempotente.',
      'Manter GEMINI_API_KEY, JWT_SECRET e MASTER_KEY exclusivamente no servidor.',
    ],
  };
}
