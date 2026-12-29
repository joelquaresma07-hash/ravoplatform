import {
  buildCraviaBlueprintJson,
  buildCraviaUniversoMarkdown,
} from '../src/game/betweenLives/craviaCanon.ts';

export interface BetweenLivesExportFile {
  path: string;
  content: string;
  language: string;
}

const GDD_MD = `# Between Lives: Where It All Begins — GDD Oficial

- **Criador:** Joel Quaresma Cravid (Biemy)
- **Estúdio:** Cravid Studios / CRAVID Game Studios
- **Tagline:** *"Você não está nascendo. Está voltando."*
- **Dedicatória:** *"Este jogo é dedicado àqueles que não esquecem, mesmo quando não lembram por quê."*
- **Plataforma-alvo inicial:** Android (Unity URP, 800 MB–1.2 GB) + PC
- **Idioma principal:** Português (PT-PT / PT-BR)
- **Modelo ético:** Zero anúncios invasivos, sem pay-to-win.

## 1. Pilares do Jogo
1. **O Mistério de El Biemy:** Figura enigmática de macacão vermelho intenso, máscara simbólica e o *Livro dos Vivos e Não Vistos*. Surge em espelhos (\`MirrorTrigger\`), às 03:00 da madrugada, sob nevoeiro ou em momentos de quase-morte/reencarnação.
2. **Dualidade de Mundos:**
   - **Bairro das Marés (Inicial):** \`#1A1A1A\` (Preto Asfalto), \`#4E5452\` (Betão Húmido), \`#D4A373\` (Ferrugem/Âmbar).
   - **Vila do Horizonte (Elite desbloqueável):** \`#F0F0F0\` (Branco Clínico), \`#00F2FF\` (Azul Neon CTI), \`#121212\` (Vidro Fumado).
   - **Glitch de El Biemy:** \`#FF0055\` (Magenta/Interferência).
3. **Karma Oculto Dual:** Integridade (ética, estudo, trabalho honesto) vs. Audácia (crime, intimidação, invasão). O *Peso da Alma* (\`integridade - audacia\`) só fica visível quando o jogador desbloqueia o app **Soul-Scan**.
4. **Sobrevivência & Pulso Emocional:** Energia (Sono), Nutrição (Fome), Higiene e Vitalidade (Saúde), integradas ao Pulso Emocional (\`neutro\`, \`alegria\`, \`tristeza\`, \`ansiedade\`, \`esperanca\`, \`raiva\`).
5. **Interface Diegética (Link-OS):** Telemóvel interno com Mensagens, Carteira (Livs L$), Mapa/GPS, Soul-Scan (oculto) e indicador Red-Wifi (\`Sinal Forte\` vs. \`Zona Morta\` no Armazém 4).

## 2. Economia Inicial (Livs — L$)
| Item | Preço | Efeito |
|------|-------|--------|
| Ração Sintética | 5 L$ | +20% Nutrição, -5 Vitalidade |
| Peixe Grelhado | 15 L$ | +60% Nutrição, +5 Energia |
| Café Forte | 8 L$ | +40% Energia, -5 Nutrição |
| Chip de Dados | 50 L$ | Item digital (persiste após a morte!) |
| Mochila Velha | 100 L$ | +4 espaços de inventário (2 → 6 slots) |

## 3. Prova Nacional (Escola Pública)
Acerte 4 ou 5 de 5 para receber o diploma **"Cidadão Consciente"**, +200 L$ e desbloquear a Vila do Horizonte. Errar a questão #3 (El Biemy) dispara o e-mail anónimo: *"Até a tua educação ignora a verdade. Olha para trás."*

## 4. Os 5 Finais & Reencarnação (New Game+)
- **Realização:** Equilíbrio emocional, diploma e integridade alta.
- **Fuga:** Escolha de traição ou laços rompidos.
- **Reversão:** Colapso/morte e regresso com memória parcial.
- **Eterno:** Observação contínua através de múltiplos ciclos.
- **Revelação (Secreto):** O avatar é um fragmento esquecido do próprio El Biemy.
`;

const MANIFEST_JSON = JSON.stringify(
  {
    schemaVersion: 1,
    project: {
      id: 'between-lives-where-it-all-begins',
      name: 'Between Lives: Where It All Begins',
      creator: 'Joel Quaresma Cravid (Biemy)',
      studio: 'Cravid Studios',
      tagline: 'Você não está nascendo. Está voltando.',
      language: 'pt',
      targets: ['android', 'pc', 'web-vertical-slice'],
      genre: ['life-sim', 'narrative-rpg', 'psychological-mystery'],
      zeroAds: true,
    },
    engine: {
      id: 'unity',
      recommendedVersion: '2022.3 LTS',
      renderPipeline: 'URP',
      targetSizeMb: '800-1200',
    },
    palettes: {
      bairroDasMares: ['#1A1A1A', '#4E5452', '#D4A373'],
      vilaDoHorizonte: ['#F0F0F0', '#00F2FF', '#121212'],
      elBiemyGlitch: '#FF0055',
    },
    scriptsCount: 18,
    craviaAddendum: true,
    districtsCount: 6,
    factionsCount: 6,
    martialArtsCount: 6,
    maxLevel: 100,
    status: 'vertical_slice_playable',
  },
  null,
  2
);

const README_MD = `# Between Lives: Where It All Begins — Kit Unity URP

Gerado pelo **RAVO STUDIO Game Lab** a partir do documento oficial de **Joel Quaresma Cravid (Cravid Studios)**.

## Como montar na Unity (2022.3 LTS + URP)
1. Crie um novo projeto Unity com o template **Universal Render Pipeline (URP)**.
2. Vá a **File > Build Settings > Android > Switch Platform**.
3. Copie a pasta \`between-lives/unity/Assets/Scripts/\` para \`Assets/Scripts/\` do seu projeto.
4. Crie um GameObject \`_Systems\` e anexe: \`GameManager\`, \`TimeManager\`, \`KarmaSystem\`, \`EmotionSystem\`, \`PoliceSystem\`, \`ElBiemySystem\`, \`SaveManager\`, \`EducationSystem\`, \`JobSystem\`.
5. No avatar do jogador anexe \`PlayerStats\`, \`InventoryManager\` e \`MobileSystem\`.
6. Nos espelhos e portas de interior anexe \`MirrorTrigger\` e \`AudioAmbiente\`.
7. Nos NPCs anexe \`NPCController\`.

## Documentação incluída
- \`GDD.md\` — Visão geral e pilares de *Between Lives: Where It All Begins*
- \`CRAVIA_AI_UNIVERSO.md\` — Adenda oficial consolidada (6 distritos, Fenda, facções, artes marciais, níveis 1–100 e vertical slice)
- \`cravia-blueprint.json\` — Estrutura canónica em JSON pronta para importação
- \`manifest.json\` — Metadados do kit Unity URP

## Scripts incluídos (18)
1. \`GameManager.cs\`
2. \`TimeManager.cs\`
3. \`PlayerStats.cs\`
4. \`EmotionSystem.cs\`
5. \`KarmaSystem.cs\`
6. \`InventoryManager.cs\`
7. \`JobSystem.cs\`
8. \`EducationSystem.cs\`
9. \`PoliceSystem.cs\`
10. \`NPCController.cs\`
11. \`ElBiemySystem.cs\`
12. \`SaveManager.cs\`
13. \`MirrorTrigger.cs\`
14. \`AudioAmbiente.cs\`
15. \`MobileSystem.cs\`
16. \`FendaSystem.cs\`
17. \`FactionReputationSystem.cs\`
18. \`CombatProgressionSystem.cs\`
`;

const UNITY_SCRIPTS: Array<{ name: string; content: string }> = [
  {
    name: 'GameManager.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        [Header("Ciclo de Vidas")]
        public int lifeNumber = 1;
        public int currentDay = 1;
        public string currentNeighborhood = "Bairro das Marés";
        public bool vilaUnlocked = false;
        public bool hasDiploma = false;

        public static event Action OnDayStart;
        public static event Action OnDayEnd;
        public static event Action<int> OnReincarnation;

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                DontDestroyOnLoad(gameObject);
            }
            else
            {
                Destroy(gameObject);
            }
        }

        private void Start()
        {
            OnDayStart?.Invoke();
        }

        public void EndDay()
        {
            OnDayEnd?.Invoke();
            currentDay++;
            OnDayStart?.Invoke();
        }

        public void Reincarnate()
        {
            lifeNumber++;
            currentDay = 1;
            currentNeighborhood = "Bairro das Marés";
            OnReincarnation?.Invoke(lifeNumber);
            Debug.Log($"[Between Lives] Vida #{lifeNumber}: Você não está nascendo. Está voltando.");
        }
    }
}
`,
  },
  {
    name: 'TimeManager.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public enum WeatherType { Sol, Chuva, Nevoeiro }

    public class TimeManager : MonoBehaviour
    {
        public static TimeManager Instance { get; private set; }

        [Header("Relógio (1 min real = 1h no jogo)")]
        [Range(0, 23)] public int horaAtual = 8;
        public float segundosPorHora = 60f;
        public WeatherType climaAtual = WeatherType.Sol;

        private float timer;
        public static event Action<int, WeatherType> OnTimeChanged;
        public static event Action OnThreeAMTrigger;

        private void Awake()
        {
            if (Instance == null) Instance = this;
            else Destroy(gameObject);
        }

        private void Update()
        {
            timer += Time.deltaTime;
            if (timer >= segundosPorHora)
            {
                timer = 0f;
                AvancarHora(1);
            }
        }

        public void AvancarHora(int horas)
        {
            horaAtual = (horaAtual + horas) % 24;
            if (horaAtual == 0 && GameManager.Instance != null)
            {
                GameManager.Instance.EndDay();
                SorteiaClima();
            }
            if (horaAtual == 3)
            {
                OnThreeAMTrigger?.Invoke();
            }
            OnTimeChanged?.Invoke(horaAtual, climaAtual);
        }

        private void SorteiaClima()
        {
            float r = UnityEngine.Random.value;
            if (r < 0.22f) climaAtual = WeatherType.Nevoeiro;
            else if (r < 0.55f) climaAtual = WeatherType.Chuva;
            else climaAtual = WeatherType.Sol;
        }
    }
}
`,
  },
  {
    name: 'PlayerStats.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class PlayerStats : MonoBehaviour
    {
        [Header("As 4 Barras de Sobrevivência")]
        [Range(0, 100)] public float energia = 92f;
        [Range(0, 100)] public float nutricao = 85f;
        [Range(0, 100)] public float higiene = 88f;
        [Range(0, 100)] public float vitalidade = 100f;

        [Header("Economia")]
        public float livs = 50f;
        public string avatarName = "Viajante";

        private void Update()
        {
            float dt = Time.deltaTime;
            energia = Mathf.Max(0f, energia - 0.12f * dt);
            nutricao = Mathf.Max(0f, nutricao - 0.15f * dt);
            higiene = Mathf.Max(0f, higiene - 0.08f * dt);

            if (TimeManager.Instance != null && TimeManager.Instance.climaAtual == WeatherType.Chuva)
            {
                vitalidade = Mathf.Max(0f, vitalidade - 0.1f * dt);
            }

            if (nutricao <= 0f || vitalidade <= 0f)
            {
                if (ElBiemySystem.Instance != null)
                    ElBiemySystem.Instance.JulgarAlma("reversao");
            }
        }

        public void AlterarLivs(float delta) => livs = Mathf.Max(0f, livs + delta);
        public void Descansar() => energia = 100f;
    }
}
`,
  },
  {
    name: 'EmotionSystem.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public enum EmotionState { Neutro, Alegria, Tristeza, Ansiedade, Esperanca, Raiva }

    public class EmotionSystem : MonoBehaviour
    {
        public EmotionState estadoAtual = EmotionState.Neutro;
        [Range(0, 100)] public int stress = 18;
        [Range(0, 100)] public int esperanca = 55;

        public event Action<EmotionState> OnEmotionChanged;

        public void Alterar(int deltaStress, int deltaEsperanca)
        {
            stress = Mathf.Clamp(stress + deltaStress, 0, 100);
            esperanca = Mathf.Clamp(esperanca + deltaEsperanca, 0, 100);

            if (stress >= 75) estadoAtual = EmotionState.Ansiedade;
            else if (stress >= 55 && esperanca < 35) estadoAtual = EmotionState.Raiva;
            else if (esperanca <= 25) estadoAtual = EmotionState.Tristeza;
            else if (esperanca >= 80) estadoAtual = EmotionState.Alegria;
            else if (esperanca >= 62) estadoAtual = EmotionState.Esperanca;
            else estadoAtual = EmotionState.Neutro;

            OnEmotionChanged?.Invoke(estadoAtual);
        }

        public void SentarERespirar() => Alterar(-30, 18);
    }
}
`,
  },
  {
    name: 'KarmaSystem.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class KarmaSystem : MonoBehaviour
    {
        public static KarmaSystem Instance { get; private set; }

        [Header("Karma Oculto (Visível só via Soul-Scan)")]
        public int pontosIntegridade = 0;
        public int pontosAudacia = 0;
        public bool soulScanUnlocked = false;

        private void Awake()
        {
            if (Instance == null) Instance = this;
            else Destroy(gameObject);
        }

        public int ObterPesoDaAlma() => pontosIntegridade - pontosAudacia;

        public void AlterarKarma(int integridade, int audacia)
        {
            pontosIntegridade += integridade;
            pontosAudacia += audacia;

            if (ObterPesoDaAlma() < -10 && ElBiemySystem.Instance != null)
            {
                ElBiemySystem.Instance.DispararGlitch("Sentes um arrepio... El Biemy está a observar.");
            }
        }
    }
}
`,
  },
  {
    name: 'InventoryManager.cs',
    content: `using System;
using System.Collections.Generic;
using UnityEngine;

namespace BetweenLives
{
    [Serializable]
    public class ItemData
    {
        public string id;
        public string nome;
        public bool digital;
        public bool consumivel;
    }

    public class InventoryManager : MonoBehaviour
    {
        public int espacosDisponiveis = 2; // Bolsos iniciais; Mochila Velha adiciona +4
        public bool mochilaEquipada = false;
        public List<ItemData> itens = new List<ItemData>();

        public bool AdicionarItem(ItemData item)
        {
            if (itens.Count >= espacosDisponiveis)
            {
                Debug.Log("[Inventário] Sem espaço! Precisas da Mochila Velha (100 L$).");
                return false;
            }
            itens.Add(item);
            return true;
        }

        public void EquiparMochilaVelha()
        {
            if (!mochilaEquipada)
            {
                mochilaEquipada = true;
                espacosDisponiveis += 4;
            }
        }

        public void LimparItensFisicosAoMorrer()
        {
            itens.RemoveAll(i => !i.digital);
        }
    }
}
`,
  },
  {
    name: 'JobSystem.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class JobSystem : MonoBehaviour
    {
        public PlayerStats stats;
        public KarmaSystem karma;
        public EmotionSystem emotion;

        public void TrabalharCaisSul()
        {
            if (TimeManager.Instance != null) TimeManager.Instance.AvancarHora(4);
            if (stats != null)
            {
                stats.AlterarLivs(25f);
                stats.energia = Mathf.Max(0f, stats.energia - 22f);
                stats.higiene = Mathf.Max(0f, stats.higiene - 14f);
            }
            if (karma != null) karma.AlterarKarma(4, 0);
            if (emotion != null) emotion.Alterar(10, 4);
        }
    }
}
`,
  },
  {
    name: 'EducationSystem.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class EducationSystem : MonoBehaviour
    {
        public bool provaConcluida = false;
        public int melhorNota = 0;

        public void AvaliarProvaNacional(int acertos, bool errouElBiemy, PlayerStats stats)
        {
            melhorNota = Mathf.Max(melhorNota, acertos);
            if (errouElBiemy && ElBiemySystem.Instance != null)
            {
                ElBiemySystem.Instance.EnviarMensagemAnonima("Até a tua educação ignora a verdade. Olha para trás.");
            }
            if (acertos >= 4 && !provaConcluida)
            {
                provaConcluida = true;
                if (stats != null) stats.AlterarLivs(200f);
                if (GameManager.Instance != null)
                {
                    GameManager.Instance.hasDiploma = true;
                    GameManager.Instance.vilaUnlocked = true;
                }
            }
        }
    }
}
`,
  },
  {
    name: 'PoliceSystem.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class PoliceSystem : MonoBehaviour
    {
        [Range(0, 5)] public int nivelProcurado = 0;
        public bool mandadoAtivo = false;

        public void RegistrarCrime(int gravidade)
        {
            nivelProcurado = Mathf.Clamp(nivelProcurado + gravidade, 0, 5);
            if (nivelProcurado >= 2) mandadoAtivo = true;
            if (nivelProcurado >= 3 && ElBiemySystem.Instance != null)
            {
                ElBiemySystem.Instance.DispararGlitch("Grades de ferro são fáceis. Cuidado com as grades da alma.");
            }
        }

        public void LimparMandado()
        {
            nivelProcurado = 0;
            mandadoAtivo = false;
        }
    }
}
`,
  },
  {
    name: 'NPCController.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class NPCController : MonoBehaviour
    {
        public string npcName = "Manuel";
        public string local = "O Último Porto";
        public int afinidade = 0;
        public bool desconfia = false;

        public void Interagir(KarmaSystem karma)
        {
            if (karma != null && karma.ObterPesoDaAlma() < -10)
            {
                desconfia = true;
                afinidade -= 5;
                Debug.Log($"[{npcName}] Olha para ti com receio...");
            }
            else
            {
                afinidade += 5;
                Debug.Log($"[{npcName}] Cumprimenta-te com respeito.");
            }
        }
    }
}
`,
  },
  {
    name: 'ElBiemySystem.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public class ElBiemySystem : MonoBehaviour
    {
        public static ElBiemySystem Instance { get; private set; }

        public event Action<string> OnGlitchTriggered;
        public event Action<string> OnAnonymousMessage;

        private void Awake()
        {
            if (Instance == null) Instance = this;
            else Destroy(gameObject);
        }

        private void OnEnable() => TimeManager.OnThreeAMTrigger += OnThreeAM;
        private void OnDisable() => TimeManager.OnThreeAMTrigger -= OnThreeAM;

        private void OnThreeAM()
        {
            DispararGlitch("Você não está nascendo. Está voltando.");
        }

        public void DispararGlitch(string frase)
        {
            if (KarmaSystem.Instance != null) KarmaSystem.Instance.soulScanUnlocked = true;
            OnGlitchTriggered?.Invoke(frase);
        }

        public void EnviarMensagemAnonima(string texto)
        {
            OnAnonymousMessage?.Invoke(texto);
        }

        public void JulgarAlma(string finalId)
        {
            DispararGlitch($"Julgamento ({finalId}): Nada é grátis. Deves-me uma.");
            if (GameManager.Instance != null) GameManager.Instance.Reincarnate();
        }
    }
}
`,
  },
  {
    name: 'SaveManager.cs',
    content: `using System.IO;
using UnityEngine;

namespace BetweenLives
{
    public class SaveManager : MonoBehaviour
    {
        private string SavePath => Path.Combine(Application.persistentDataPath, "between_lives_save.json");

        public void SaveCheckpoint(PlayerStats stats, KarmaSystem karma)
        {
            var payload = new SavePayload
            {
                avatarName = stats.avatarName,
                livs = stats.livs,
                energia = stats.energia,
                nutricao = stats.nutricao,
                higiene = stats.higiene,
                vitalidade = stats.vitalidade,
                integridade = karma.pontosIntegridade,
                audacia = karma.pontosAudacia,
                lifeNumber = GameManager.Instance != null ? GameManager.Instance.lifeNumber : 1,
            };
            File.WriteAllText(SavePath, JsonUtility.ToJson(payload, true));
            Debug.Log("[O Sono da Alma] Checkpoint salvo.");
        }

        [System.Serializable]
        private class SavePayload
        {
            public string avatarName;
            public float livs;
            public float energia;
            public float nutricao;
            public float higiene;
            public float vitalidade;
            public int integridade;
            public int audacia;
            public int lifeNumber;
        }
    }
}
`,
  },
  {
    name: 'MirrorTrigger.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class MirrorTrigger : MonoBehaviour
    {
        public GameObject reflexoElBiemy;
        private bool acionado = false;

        private void OnTriggerEnter(Collider other)
        {
            if (acionado || !other.CompareTag("Player")) return;
            acionado = true;
            if (reflexoElBiemy != null) reflexoElBiemy.SetActive(true);
            if (ElBiemySystem.Instance != null)
            {
                ElBiemySystem.Instance.DispararGlitch("Não me chame de você.");
            }
            Invoke(nameof(EsconderReflexo), 2.2f);
        }

        private void EsconderReflexo()
        {
            if (reflexoElBiemy != null) reflexoElBiemy.SetActive(false);
        }
    }
}
`,
  },
  {
    name: 'AudioAmbiente.cs',
    content: `using UnityEngine;
using UnityEngine.Audio;

namespace BetweenLives
{
    public class AudioAmbiente : MonoBehaviour
    {
        public AudioMixerSnapshot snapshotInterior;
        public AudioMixerSnapshot snapshotExterior;
        public float tempoTransicao = 1.0f;

        private void OnTriggerEnter(Collider other)
        {
            if (other.CompareTag("Player") && snapshotInterior != null)
                snapshotInterior.TransitionTo(tempoTransicao);
        }

        private void OnTriggerExit(Collider other)
        {
            if (other.CompareTag("Player") && snapshotExterior != null)
                snapshotExterior.TransitionTo(tempoTransicao);
        }
    }
}
`,
  },
  {
    name: 'MobileSystem.cs',
    content: `using UnityEngine;

namespace BetweenLives
{
    public class MobileSystem : MonoBehaviour
    {
        [Header("Link-OS (Interface Diegética)")]
        public GameObject painelTelemovel;
        public bool zonaMortaSemWifi = false;
        public bool estaAberto = false;

        public void ToggleMobile()
        {
            estaAberto = !estaAberto;
            if (painelTelemovel != null) painelTelemovel.SetActive(estaAberto);
        }

        public bool PodeReceberSinal() => !zonaMortaSemWifi;
    }
}
`,
  },
  {
    name: 'FendaSystem.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public enum FendaRiskLevel { Baixo, Moderado, Alto, Critico }

    public class FendaSystem : MonoBehaviour
    {
        public static FendaSystem Instance { get; private set; }

        [Header("Mistério da Fenda")]
        [Range(0, 100)] public int intensidadeAtual = 10;
        public FendaRiskLevel nivelRisco = FendaRiskLevel.Baixo;
        public bool eventoAtivo = false;

        public event Action<int, FendaRiskLevel> OnFendaAvaliada;
        public event Action<string> OnFendaAnomalia;

        private void Awake()
        {
            if (Instance == null) Instance = this;
            else Destroy(gameObject);
        }

        private void OnEnable() => TimeManager.OnTimeChanged += OnHoraAlterada;
        private void OnDisable() => TimeManager.OnTimeChanged -= OnHoraAlterada;

        private void OnHoraAlterada(int hora, WeatherType clima)
        {
            int audacia = KarmaSystem.Instance != null ? KarmaSystem.Instance.pontosAudacia : 0;
            int repOrdem = FactionReputationSystem.Instance != null
                ? FactionReputationSystem.Instance.ObterReputacao(FactionId.OrdemDaFenda)
                : 0;
            AvaliarRisco(hora, clima, audacia, repOrdem);
        }

        public FendaRiskLevel AvaliarRisco(int hora, WeatherType clima, int audacia, int ordemDaFendaRep)
        {
            int h = ((hora % 24) + 24) % 24;
            int score = 10;

            if (h >= 0 && h <= 4)
            {
                score += 30;
                if (h == 3) score += 15;
            }
            else if (h >= 22)
            {
                score += 15;
            }

            if (clima == WeatherType.Nevoeiro) score += 25;
            else if (clima == WeatherType.Chuva) score += 10;

            int aud = Mathf.Max(0, audacia);
            if (aud >= 60) score += 20;
            else if (aud >= 30) score += 10;

            if (ordemDaFendaRep <= -40) score += 15;
            else if (ordemDaFendaRep >= 60) score -= 10;

            intensidadeAtual = Mathf.Clamp(score, 0, 100);
            if (intensidadeAtual >= 75) nivelRisco = FendaRiskLevel.Critico;
            else if (intensidadeAtual >= 50) nivelRisco = FendaRiskLevel.Alto;
            else if (intensidadeAtual >= 25) nivelRisco = FendaRiskLevel.Moderado;
            else nivelRisco = FendaRiskLevel.Baixo;

            OnFendaAvaliada?.Invoke(intensidadeAtual, nivelRisco);

            if (nivelRisco == FendaRiskLevel.Critico)
            {
                eventoAtivo = true;
                OnFendaAnomalia?.Invoke("Distorção detectada: a Fenda responde à madrugada.");
                if (ElBiemySystem.Instance != null)
                {
                    ElBiemySystem.Instance.DispararGlitch("Quando tudo doer, procure a rua que nunca esteve no mapa.");
                }
            }
            else
            {
                eventoAtivo = false;
            }

            return nivelRisco;
        }
    }
}
`,
  },
  {
    name: 'FactionReputationSystem.cs',
    content: `using System;
using System.Collections.Generic;
using UnityEngine;

namespace BetweenLives
{
    public enum FactionId { Policia, Gangues, Hunters, Empresarios, Freelancers, OrdemDaFenda }
    public enum FactionStanding { Hostil, Desconfiado, Neutro, Aliado, Devoto }

    public class FactionReputationSystem : MonoBehaviour
    {
        public static FactionReputationSystem Instance { get; private set; }

        [Header("Sistema de Hunters")]
        public int contratosAtivos = 0;
        public int maxContratosAtivos = 3;

        private readonly Dictionary<FactionId, int> reputacoes = new Dictionary<FactionId, int>();
        public event Action<FactionId, int, FactionStanding> OnReputationChanged;

        private void Awake()
        {
            if (Instance == null)
            {
                Instance = this;
                foreach (FactionId id in Enum.GetValues(typeof(FactionId)))
                {
                    reputacoes[id] = 0;
                }
            }
            else
            {
                Destroy(gameObject);
            }
        }

        public int ObterReputacao(FactionId faccao)
        {
            return reputacoes.TryGetValue(faccao, out int valor) ? valor : 0;
        }

        public FactionStanding ObterEstatuto(FactionId faccao)
        {
            int rep = Mathf.Clamp(ObterReputacao(faccao), -100, 100);
            if (rep <= -40) return FactionStanding.Hostil;
            if (rep <= -10) return FactionStanding.Desconfiado;
            if (rep < 25) return FactionStanding.Neutro;
            if (rep < 70) return FactionStanding.Aliado;
            return FactionStanding.Devoto;
        }

        public void AlterarReputacao(FactionId faccao, int delta)
        {
            int novo = Mathf.Clamp(ObterReputacao(faccao) + delta, -100, 100);
            reputacoes[faccao] = novo;
            OnReputationChanged?.Invoke(faccao, novo, ObterEstatuto(faccao));
        }

        public bool PodeAceitarContratoHunter(int nivelJogador, int nivelMinimo)
        {
            if (maxContratosAtivos <= 0 || contratosAtivos < 0) return false;
            return contratosAtivos < maxContratosAtivos && nivelJogador >= nivelMinimo;
        }

        public bool AceitarContratoHunter(int nivelJogador, int nivelMinimo)
        {
            if (!PodeAceitarContratoHunter(nivelJogador, nivelMinimo)) return false;
            contratosAtivos++;
            return true;
        }
    }
}
`,
  },
  {
    name: 'CombatProgressionSystem.cs',
    content: `using System;
using UnityEngine;

namespace BetweenLives
{
    public enum MartialArtStyle { Boxe, Taekwondo, MuayThai, JiuJitsu, Karate, KravMaga }

    public class CombatProgressionSystem : MonoBehaviour
    {
        public const int MaxLevel = 100;

        [Header("Progressão (Níveis 1–100)")]
        public int xpTotal = 0;
        [Range(1, MaxLevel)] public int nivelAtual = 1;
        public MartialArtStyle estiloAtivo = MartialArtStyle.Boxe;

        public event Action<int> OnLevelUp;
        public event Action<MartialArtStyle> OnStyleChanged;

        public static int GetXpForLevel(int level)
        {
            int clamped = Mathf.Clamp(level, 1, MaxLevel);
            if (clamped == 1) return 0;
            int n = clamped - 1;
            return 100 * n + 25 * n * n;
        }

        public void AdicionarXp(int quantidade)
        {
            if (quantidade <= 0) return;
            xpTotal += quantidade;

            int anterior = nivelAtual;
            while (nivelAtual < MaxLevel && xpTotal >= GetXpForLevel(nivelAtual + 1))
            {
                nivelAtual++;
            }

            if (nivelAtual > anterior)
            {
                OnLevelUp?.Invoke(nivelAtual);
            }
        }

        public void SelecionarEstilo(MartialArtStyle novoEstilo)
        {
            estiloAtivo = novoEstilo;
            OnStyleChanged?.Invoke(estiloAtivo);
        }
    }
}
`,
  },
];

export function buildBetweenLivesExportFiles(): BetweenLivesExportFile[] {
  const files: BetweenLivesExportFile[] = [
    { path: 'between-lives/GDD.md', content: GDD_MD, language: 'markdown' },
    { path: 'between-lives/CRAVIA_AI_UNIVERSO.md', content: buildCraviaUniversoMarkdown(), language: 'markdown' },
    { path: 'between-lives/cravia-blueprint.json', content: buildCraviaBlueprintJson(), language: 'json' },
    { path: 'between-lives/manifest.json', content: MANIFEST_JSON, language: 'json' },
    { path: 'between-lives/README.md', content: README_MD, language: 'markdown' },
  ];

  for (const script of UNITY_SCRIPTS) {
    files.push({
      path: `between-lives/unity/Assets/Scripts/${script.name}`,
      content: script.content,
      language: 'csharp',
    });
  }

  return files;
}
