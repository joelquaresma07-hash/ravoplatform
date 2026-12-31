import {
  buildAndroidWorkflowYaml,
  buildCapacitorConfigJson,
  defaultPackageId,
} from './androidDiagnostics.ts';
import type { ProjectTarget } from '../types.ts';

export interface StarterFileSpec {
  name: string;
  mimeType: string;
  content: string;
}

export function buildNetworkSecurityXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;
}

export function buildAndroidGuideMarkdown(projectName: string, packageId: string): string {
  return `# Guia de Compilação Android — ${projectName}

> **Nota honesta:** este pacote reúne toda a estrutura de configuração, segurança de rede e workflow CI/CD. A compilação binária real do ficheiro \`.apk\` ou \`.aab\` decorre no GitHub Actions ou num computador com Android Studio.

## Como gerar o APK via GitHub Actions
1. Extrai este ZIP e envia os ficheiros para um repositório no GitHub.
2. Confirma que \`.github/workflows/android-apk.yml\` e \`capacitor.config.json\` estão na raiz.
3. No GitHub, abre **Actions → Run workflow**.
4. Descarrega o artefacto gerado quando terminar.

## Identidade configurada
- **Package ID:** \`${packageId}\`
- **Pasta web:** \`dist\`
`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStarterFilesForTemplate(params: {
  templateId: string;
  projectName: string;
  description: string;
  target: ProjectTarget;
}): StarterFileSpec[] {
  const { templateId, projectName, description, target } = params;
  if (templateId === 'blank-universal' || templateId === 'android-rescue') {
    return [];
  }

  const pkgId = defaultPackageId(projectName);
  const safeName = escapeHtml(projectName);
  const safeDesc = escapeHtml(description || 'Projeto criado no RAVO STUDIO.');
  const files: StarterFileSpec[] = [];

  files.push({
    name: 'README.md',
    mimeType: 'text/markdown',
    content: `# ${projectName}\n\n${description || 'Projeto criado no RAVO STUDIO.'}\n\n- **Plataforma alvo:** ${target.toUpperCase()}\n- **Template:** ${templateId}\n- **Package ID:** \`${pkgId}\`\n`,
  });

  if (target === 'android' || target === 'web' || target === 'unity') {
    files.push({
      name: 'index.html',
      mimeType: 'text/html',
      content: `<!doctype html>
<html lang="pt">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${safeName}</title>
    <link rel="manifest" href="manifest.json" />
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0b1220;
        color: #f1f5f9;
        font-family: system-ui, -apple-system, sans-serif;
        padding: 24px;
        box-sizing: border-box;
      }
      main {
        max-width: 440px;
        width: 100%;
        background: #0f1a2e;
        border: 1px solid rgba(0, 229, 255, 0.3);
        border-radius: 20px;
        padding: 24px;
      }
      .tag {
        color: #00e5ff;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        margin: 0 0 8px;
      }
      h1 { margin: 0 0 10px; font-size: 24px; }
      p { margin: 0 0 16px; color: #cbd5e1; line-height: 1.5; font-size: 14px; }
      .btn {
        display: inline-block;
        background: #00e5ff;
        color: #0b1220;
        font-weight: 700;
        font-size: 14px;
        padding: 12px 18px;
        border-radius: 12px;
        text-decoration: none;
      }
    </style>
  </head>
  <body>
    <main>
      <p class="tag">${target === 'android' ? 'Android / Mobile' : 'Web App / PWA'}</p>
      <h1>${safeName}</h1>
      <p>${safeDesc}</p>
      <span class="btn">Pronto para evoluir</span>
    </main>
  </body>
</html>
`,
    });

    files.push({
      name: 'manifest.json',
      mimeType: 'application/json',
      content: JSON.stringify(
        {
          name: projectName,
          short_name: projectName.slice(0, 14),
          start_url: '/',
          display: 'standalone',
          background_color: '#0B1220',
          theme_color: '#00E5FF',
          description: description || 'Aplicação criada no RAVO STUDIO.',
        },
        null,
        2,
      ),
    });
  }

  if (target === 'android') {
    const simInput = {
      projectName,
      packageId: pkgId,
      versionName: '1.0.0',
      versionCode: 1,
      minSdk: 24,
      targetSdk: 35,
      profile: 'debug' as const,
      minifyEnabled: true,
      blockCleartext: true,
      offlinePwa: true,
      permissions: ['INTERNET', 'ACCESS_NETWORK_STATE'] as Array<'INTERNET' | 'ACCESS_NETWORK_STATE'>,
      files: [],
    };
    files.push({
      name: 'capacitor.config.json',
      mimeType: 'application/json',
      content: buildCapacitorConfigJson(simInput),
    });
    files.push({
      name: 'android-apk.yml',
      mimeType: 'text/yaml',
      content: buildAndroidWorkflowYaml(simInput),
    });
  }

  if (templateId === 'desktop-node') {
    files.push({
      name: 'server.js',
      mimeType: 'text/javascript',
      content: `import http from 'node:http';\n\nconst port = Number(process.env.PORT || 3000);\n\nconst server = http.createServer((req, res) => {\n  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });\n  res.end(JSON.stringify({ app: ${JSON.stringify(projectName)}, status: 'ok', path: req.url }));\n});\n\nserver.listen(port, () => console.log('Servidor ativo na porta', port));\n`,
    });
  }

  if (templateId === 'desktop-python') {
    files.push({
      name: 'main.py',
      mimeType: 'text/x-python',
      content: `"""${projectName} — Script inicial criado no RAVO STUDIO."""\n\ndef main():\n    print("Projeto pronto:", ${JSON.stringify(projectName)})\n\nif __name__ == "__main__":\n    main()\n`,
    });
  }

  return files;
}
