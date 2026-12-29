# RAVO STUDIO — Carta Oficial de Continuidade e Entrada

**Data de emissão:** 23 de dezembro de 2026  
**Projeto:** RAVO STUDIO  
**Responsável pelo projeto:** Joel Quaresma Biemy (Joel Quaresma Cravid / Cravid Studios)  
**Idioma principal:** Português europeu (PT-PT)  
**Objetivo:** Permitir retomar o trabalho imediatamente noutra página, sessão ou ambiente, sem recomeçar o planeamento, sem perder decisões e sem expor credenciais.

> **Regra de ouro:** *NÃO recomeçar o projeto.* Nome, visão, paleta, arquitetura e prioridades já estão definidos. Esta carta transfere o estado real, separa o que está implementado do que é planeado ou simulado e indica os próximos passos concretos.

---

## 1. Visão Oficial e Decisões Fixas

Posicionamento aprovado: **«uma estação de trabalho inteligente que transforma intenção em software rastreável».**

Decisões preservadas:
1. **Nome oficial:** `RAVO STUDIO`.
2. **Idioma principal:** Português europeu (PT-PT), preservando termos técnicos, APIs e comandos originais quando útil.
3. **Plataformas:** Android (telemóvel como estação de trabalho real) e computador, com paridade progressiva.
4. **Política de custos:** Gratuito primeiro (open source e quotas transparentes sempre que viável); recursos pagos exigem confirmação explícita.
5. **Modos de operação:** **Supervisionado** (por omissão — pede aprovação humana em alterações relevantes) e **Automático** (acelera ações reversíveis e autorizadas).
6. **Continuidade e recuperação:** Histórico, checkpoints, backup JSON/Markdown/PDF e sincronização idempotente.
7. **Sem anúncios intrusivos:** A experiência deve evitar interrupções e anúncios constantes.
8. **Regra de honestidade técnica:** Nunca declarar módulos planeados ou simulados como concluídos ou validados sem testes reais.

Identidade visual (**estação de comando editorial dark-first**):
- Fundo grafite profundo: `#0B1220`
- Cor proprietária (ciano elétrico RAVO): `#42D9D0` / `#00E5FF`
- Violeta: inteligência, planeamento e revisão humana
- Laranja/âmbar: pausa, atenção ou risco
- Verde/esmeralda: apenas estados efetivamente concluídos ou testados
- Monograma: **R** ciano com ponto violeta (presença humana na revisão).

---

## 2. Separação Obrigatória entre as Duas Bases de Código

Para evitar confusões técnicas, distinguem-se duas árvores documentadas no histórico:

1. **RAVO STUDIO Mobile MVP 0.1 (Expo Router — árvore de referência móvel):**
   - Stack: Expo Router, React Native, TypeScript, NativeWind, `AsyncStorage`, starter Express/tRPC + Drizzle (portas 8081 Metro / 3000 API).
   - Âmbito entregue nessa árvore: dashboard, projetos, tarefas, histórico de atividade, alternância local de modo (`Supervisionado`/`Automático`), persistência local e exportação JSON.
   - Limite: análise real de PDF/DOCX/ZIP, editor/terminal remoto, IA ligada a modelo, sync cloud, Game Lab Unity/Unreal e APK/AAB permanecem planeados ou preparados no lado móvel.

2. **RAVO STUDIO Web/PWA (este repositório atual):**
   - Stack: React 19, Vite 8, Tailwind CSS v4, `vite-plugin-pwa`, TypeScript, Express (`server/`), `pdfkit`, `zod`, `tsx`.
   - Estrutura do servidor (`server/`, 19 módulos): `ai.ts`, `androidPackage.ts`, `apiContract.ts`, `autopilot.ts`, `betweenLives.ts`, `eventBus.ts`, `extract.ts`, `gameEcosystem.ts`, `gameTestLab.ts`, `lifeQuest.ts`, `memoryPdf.ts`, `preDeliveryAudit.ts`, `runner.ts`, `security.ts`, `store.ts`, `strategySim.ts`, `templates.ts`, `types.ts`, `ws.ts`.
   - Estrutura do cliente (`src/`): `App.tsx`, `index.css`, `main.tsx`, `types.ts`, `components/`, `components/tabs/` (8 separadores), `context/`, `game/betweenLives/`, `hooks/`, `lib/` (`api.ts`, `offlineGlossary.ts`, `offlineMemory.ts`), `pages/` (8 páginas).

**Regra de integração:** Mobile e Web devem comunicar exclusivamente por contratos de API autenticados e versionados — nunca copiar código colado de PDFs diretamente para outra árvore.

---

## 3. Matriz Verdadeira de Estado dos Módulos

Classificação usada: `Planeado`, `Em desenvolvimento`, `Implementado`, `Testado`, `Validado` e `Mock/simulado` (separado rigorosamente).

| Módulo / Capacidade | Estado real atual | Notas e limites |
|---|---|---|
| RAVO PROJECTS (projetos, tarefas, histórico) | Implementado (Web) | Requer validação contínua de fluxos fim-a-fim. |
| Memória Offline e Fila de Sincronização | Implementado (Web) | `src/lib/offlineMemory.ts` com snapshot local por utilizador, fila de criação/edição/eliminação e exportação JSON/MD sanitizada. |
| Sanitização de Segredos em PDF e Exportações | Implementado (Web) | `redactSecrets()` em `server/memoryPdf.ts` e espelho no cliente; `bufferPages` desativado (`false`) para evitar páginas em branco. |
| RAVO IMPORT (upload e extração) | Implementado (Web) / Planeado (Mobile) | Extração real existe no backend Web; validar limites de tamanho e formatos no dispositivo. |
| RAVO BRAIN / Assistente IA | Implementado (Web, server-side) | `GEMINI_API_KEY` exclusivamente no servidor; nunca no cliente nem em exportações. |
| RAVO CODE & Runner Seguro | Implementado (Web) | Execução isolada local/servidor sujeita a auditoria de segurança. |
| RAVO AUTOPILOT & Reparação | Implementado (Web) | Modo supervisionado exige aprovação; validar cenários de rollback real. |
| RAVO SHIELD & Quotas | Implementado (Web) | Atenção ao cofre: garantir chave mestre persistente em produção (nunca chave efémera em memória). |
| RAVO BUILD & Empacotamento Android | Preparação de build (APK debug) | Scaffolding Capacitor/GitHub Actions não equivale a AAB assinado pronto para Play Store. |
| Firebase Auth + Firestore Sync Cloud | Contradição documental — por validar | Apenas marcar como `Validado` após testes reais de login, isolamento por utilizador, reconexão e recuperação. |
| RAVO GAME LAB (GPU cloud / streaming) | **Mock/simulado** | Não existe GPU cloud nem compilação remota Unity/Unreal real ligada. |
| RAVO REVERSE ENGINEERING | Proposta / uso restrito | Exclusivamente para análise estrutural de projetos do próprio utilizador ou devidamente autorizados. |
| Between Lives (protótipo/design) | Em desenvolvimento (design + protótipo web) | Código C#/GDScript/C++ nos arquivos históricos são rascunhos de design, não builds móveis compilados. |

---

## 4. Contrato de Memória Offline e Sincronização Idempotente

Implementado em `src/lib/offlineMemory.ts` em articulação com o backend Express (`server.ts` / `server/store.ts`):
- Evento de sincronização: `ravo:offline-sync` (`OFFLINE_SYNC_EVENT`) emitido no `window` sempre que a fila é atualizada ou sincronizada.
- Chaveamento isolado por `userId` no `localStorage` (projetos, detalhe por projeto, tarefas, memórias, fila pendente e metadados de snapshot).
- Estatísticas de snapshot (`OfflineSnapshotStats`): `lastPreparedAt`, `projectCount`, `taskCount`, `memoryCount`, `fileCount`, `pendingCount`.
- Endpoints sincronizados:
  - `POST /api/projects/:id/memories/sync` — lote até 100 entradas com `{ category, title, content, clientTempId, createdAt?, source? }`. Deduplicação idempotente por `(projectId, clientTempId)`.
  - `PATCH /api/projects/:id/memories/:memoryId` — atualização de categoria, título ou conteúdo.
  - `DELETE /api/projects/:id/memories/:memoryId` — remoção de memória.
- Exportações offline (JSON e Markdown) passam sempre por `redactSecrets()` antes da descarga por `Blob` (sem `window.alert` ou `window.open`).

---

## 5. Garantias de Segurança e Redação de Segredos

Nenhuma exportação (PDF, Markdown, JSON ou memória offline) inclui valores de `.env*`, credenciais Firebase privadas, `GEMINI_API_KEY`, `JWT_SECRET` ou `MASTER_KEY`.

Classes de redação aplicadas automaticamente por `redactSecrets()`:
1. Chaves privadas PEM (`-----BEGIN ... PRIVATE KEY-----`) -> `[REDACTED_PRIVATE_KEY]`
2. Chaves de fornecedores (`AIza...`, `sk-...`, `ghp_/gho_/ghu_/ghs_/ghr_...`, `xox...`, `AKIA...`) -> `[REDACTED_KEY]`
3. Cabeçalhos `Bearer <token>` -> `Bearer [REDACTED_TOKEN]`
4. Tokens JWT (`eyJ...`) -> `[REDACTED_JWT]`
5. Credenciais em URIs (`://user:pass@`) -> `://user:[REDACTED]@`
6. Pares chave/valor de ambiente ou configuração (`GEMINI_API_KEY`, `API_KEY`, `MASTER_KEY`, `JWT_SECRET`, `CLIENT_SECRET`, `PRIVATE_KEY`, `SECRET`, `TOKEN`, `PASSWORD`) -> `[REDACTED]`

**Risco prioritário aberto:** em snapshots históricos, a chave mestre persistente do cofre não estava configurada em ambiente de produção. Configurar sempre em variáveis de ambiente do servidor antes de utilizar segredos reais.

---

## 6. Síntese do Ecossistema de Jogos, Between Lives e CRAVIA AI

### 6.1 RAVO Game Development Ecosystem (`RAVO_STUDIO_merged__4__4b1c5ced.pdf`)
- Arquitetura em 3 níveis: (1) motores externos (`Unity`, `Unreal Engine`, `Godot`), (2) inteligência e ferramentas RAVO, (3) produção automática (`AUTOPILOT`, `BUILD`, `TEST LAB`, `OPTIMIZER`), com camada transversal de segurança, custos e versionamento.
- Níveis de entrega rigorosos: **L0** (especificado) → **L1** (gerado) → **L2** (abre no motor) → **L3** (compila) → **L4** (executa no alvo) → **L5** (testado) → **L6** (validado).
- Módulos previstos: `GAME CORE`, `WORLD`, `LIFE`, `BRAIN`, `QUEST`, `BATTLE`, `ECONOMY`, `PHYSICS`, `ANIMATION`, `GENERATOR`, `MULTIPLAYER`, `OPTIMIZER`, `TEST LAB`, `CREATOR`, `AUTO BUILD`, `REVERSE ENGINEERING`.
- Metas Android (ajustáveis por género e teste físico): Baixo **30 FPS**, Médio **30–60 FPS**, Alto **60 FPS**.
- Catálogo de jogos comerciais apenas para estudo de mecânicas e arquitetura — **zero cópia de propriedade intelectual**.

### 6.2 Between Lives: Where It All Begins (`Cravid Virtual World`)
- **Criador:** Joel Quaresma Cravid (Biemy / Cravid Studios).
- **Slogan:** *«Você não está nascendo. Está voltando.»*
- **Alvo técnico planeado:** Android, **800 MB–1,2 GB**, Unity URP, modelos low-poly PBR e iluminação baked.
- **6 bairros:** *Bairro das Marés* (`#1A1A1A` / `#4E5452` / `#D4A373`), *Vila do Horizonte* (`#F0F0F0` / `#00F2FF` / `#121212`), *Jardim das Sombras*, *Margem das Vozes*, *Dimensão Fragmentada*, *Zona Branca*.
- **NPC lendário:** *El Biemy* (macacão vermelho, máscara, *Livro dos Vivos e Não Vistos*, cor glitch `#FF0055`, som de relógio distorcido e água).
- **Elenco e pets:** Manuel, Zara, Jonas, Iasmim, Tião, Dona Beca, Sora, Isaura, Homem dos Ecos, Caleb, Neka; pets Doggo, Mimi e Tico.
- **Sistemas centrais:** Karma oculto (*Integridade* vs. *Audácia*), habilidades (*Eco-Localização*, *Mimetismo Digital*, *Sobrecarga de Pulso*, *Manipulação de Mercado*), telemóvel diegético *Link-OS* (*Soul-Scan*), *RedWise* (online) e *Red-WiFi* (local offline 4–10 jogadores), 4 barras de sobrevivência + *Pulso Emocional* + *Sentar e Respirar*, ciclo 24 min reais = 1 dia no jogo, clima dinâmico, *Provas Nacionais* (*Cidadão Consciente*, moeda *Livs*), CTI/SWAT/UCA/FOI/UPR, stealth/hacking (*Glitch-Tap* + *Protocolo de Adrenalina*), checkpoints diegéticos (*O Sono da Alma*), reencarnação / New Game+ e 5 finais (*Realização*, *Fuga*, *Reversão*, *Eterno*, *Revelação*), com monetização ética (sem pay-to-win e sem anúncios invasivos).

### 6.3 CRAVIA AI (`BetWeenLives_unido_f58423c8.pdf`, pp. 1580–1586)
- Conceito de mundo aberto urbano com ação, simulação social, economia, mistério central (*Fenda*), *Hunters*, facções, combate corporal (Boxe, Taekwondo, Muay Thai, Jiu-Jitsu, Karatê, Krav Maga), níveis 1–100 e plano de *Vertical Slice* no primeiro bairro.

---

## 7. Próximos Passos Prioritários

1. **Segurança e cofre:** garantir `MASTER_KEY`, `JWT_SECRET` e `GEMINI_API_KEY` persistentes apenas no servidor e confirmar que nenhum segredo sai nos backups ou PDFs.
2. **Validação real de testes e sincronização:** executar testes ponta-a-ponta de login, isolamento por utilizador, criação/edição/eliminação offline, reconexão e sincronização idempotente via `POST /api/projects/:id/memories/sync`.
3. **Contrato Mobile ↔ Web:** ligar o Mobile MVP (Expo Router) à API autenticada Web sem copiar código dos PDFs.
4. **Vertical slice de *Between Lives*:** escolher o motor prioritário (Unity URP ou Godot), fechar o primeiro bairro (*Bairro das Marés*) com movimento, espelho, pet, 1 missão e 1 ciclo dia/noite, medindo FPS e memória em Android real.
5. **Empacotamento Android:** evoluir o pipeline de APK debug para testes internos antes de preparar qualquer AAB assinado.
6. **Voz IA e tradução:** manter evolução modular de voz/tradução PT-PT com foco em desempenho e zero interrupções publicitárias.

---

## 8. Prompt Pronto a Colar para Retomar Noutra Sessão

```text
Estamos a continuar o projeto RAVO STUDIO (PT-PT, Android + PC, gratuito primeiro, modos Supervisionado e Automático).
Lê primeiro os ficheiros:
- /public/assets/ravo-carta-continuidade.md
- /public/assets/ravo-studio-completo-sanitizado.pdf

Regras obrigatórias:
1. NÃO recomeçar o planeamento, nome, visão ou paleta. Executar diretamente.
2. Separar sempre o Mobile MVP Expo Router da base Web/PWA React+Vite+Express.
3. Nunca apresentar módulos planeados ou mock/simulados (ex.: GPU cloud do Game Lab) como concluídos ou validados sem testes reais.
4. Nunca expor chaves de API, tokens, credenciais Firebase ou MASTER_KEY no cliente, JSON, markdown ou PDF.
5. Priorizar o vertical slice jogável de Between Lives (Bairro das Marés), segurança, sincronização offline/cloud validada e desempenho sem anúncios intrusivos.

Audita o estado atual e propõe imediatamente o próximo incremento pequeno, testável e reversível.
```
