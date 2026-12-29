import AdmZip from 'adm-zip';
import type { Project, SourceFile } from './types.ts';

function safeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'ravoapp'
  );
}

export function buildAndroidPackageFiles(project: Project): Array<{ path: string; content: string }> {
  const slug = safeSlug(project.name);
  const appId = `pt.ravostudio.${slug}`;

  const capacitorConfig = JSON.stringify(
    {
      appId,
      appName: project.name,
      webDir: 'dist',
      backgroundColor: '#0B1220',
      server: {
        androidScheme: 'https',
        cleartext: false,
      },
      android: {
        allowMixedContent: false,
        backgroundColor: '#0B1220',
        captureInput: true,
        webContentsDebuggingEnabled: false,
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

  const networkSecurityConfig = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

  const workflow = `name: Build Android APK (Debug)

on:
  workflow_dispatch:
  push:
    branches: [main]

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Setup Java 21
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Build Web Assets
        run: |
          if [ -f package.json ]; then
            npm ci || npm install
            if node -e "const p=require('./package.json'); process.exit(p.scripts && p.scripts.build ? 0 : 1)"; then
              npm run build
            fi
          fi
          mkdir -p dist
          if [ -f index.html ] && [ ! -f dist/index.html ]; then
            cp index.html dist/index.html
          fi
          test -f dist/index.html

      - name: Prepare Capacitor Android
        run: |
          npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
          if [ ! -d android ]; then
            npx cap add android
          fi
          mkdir -p android/app/src/main/res/xml
          cp android/network_security_config.xml android/app/src/main/res/xml/network_security_config.xml
          npx cap sync android
          chmod +x android/gradlew

      - name: Build Debug APK
        working-directory: android
        run: ./gradlew assembleDebug

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: ${slug}-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
`;

  const guide = `# Guia de Compilação Android APK — ${project.name}

> **Nota honesta:** O RAVO STUDIO prepara a configuração Capacitor, segurança de rede, suporte offline PWA e o workflow automático de CI/CD, mas **não compila binários APK localmente dentro do navegador/servidor**. Para obter o ficheiro \`.apk\`, execute o workflow no GitHub Actions ou compile no seu PC com Android Studio.

## Opção 1 — GitHub Actions (Recomendada, sem instalar Android SDK)
1. Envie este projeto (ZIP exportado) para um repositório GitHub.
2. Garanta que o ficheiro \`.github/workflows/android-apk.yml\` e \`android/network_security_config.xml\` estão na raiz.
3. No GitHub, abra **Actions → Build Android APK (Debug) → Run workflow**.
4. Descarregue o artefacto \`${slug}-debug-apk\` (\`app-debug.apk\`).

## Opção 2 — Compilação Local (PC com Android Studio)
\`\`\`bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
\`\`\`

## Suporte Offline, Safe Areas e Boas Práticas Android
- **HTTPS obrigatório:** \`android/network_security_config.xml\` bloqueia tráfego HTTP sem encriptação.
- **PWA / Cache local:** ao abrir o build em produção, o Service Worker armazena os assets essenciais para arranque offline.
- **Safe Areas:** o \`index.html\` usa \`viewport-fit=cover\` e o layout respeita \`env(safe-area-inset-*)\` para notch e barra de gestos.
- **Publicação na Play Store:** gere uma keystore de release (\`keytool\`) e troque \`./gradlew assembleDebug\` por \`./gradlew bundleRelease\`.

## Identificador Gerado
- **appId:** \`${appId}\`
- **webDir:** \`dist\`
`;

  return [
    { path: 'capacitor.config.json', content: capacitorConfig },
    { path: 'android/network_security_config.xml', content: networkSecurityConfig },
    { path: '.github/workflows/android-apk.yml', content: workflow },
    { path: 'ANDROID_BUILD_GUIDE.md', content: guide },
  ];
}

export function buildAndroidZipBuffer(project: Project, sourceFiles: SourceFile[]): Buffer {
  const zip = new AdmZip();
  for (const f of sourceFiles) {
    zip.addFile(f.path, Buffer.from(f.content, 'utf8'));
  }
  const androidFiles = buildAndroidPackageFiles(project);
  for (const af of androidFiles) {
    zip.addFile(af.path, Buffer.from(af.content, 'utf8'));
  }
  return zip.toBuffer();
}
