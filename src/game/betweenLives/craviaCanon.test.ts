import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADRENALINE_PROTOCOL_LAYERS,
  BETWEEN_LIVES_DISTRICTS,
  BETWEEN_LIVES_META,
  CRAVIA_FACTIONS,
  CRAVIA_MARTIAL_ARTS,
  CRAVIA_PROPERTY_TYPES,
  DIEGETIC_CHECKPOINTS,
  EL_BIEMY_QUESTS,
  GLOBAL_EVENTS,
  MAIN_QUEST_CHAPTERS,
  NETWORK_MODES,
  PITCH_DECK_SLIDES,
  ROADMAP_12_MONTHS,
  SPECIAL_DIVISIONS,
  SUPPORTED_LANGUAGES,
  buildCraviaBlueprintJson,
  buildCraviaUniversoMarkdown,
  canAcceptHunterContract,
  computeLevelFromXp,
  computeVerticalSliceProgress,
  evaluateFendaRisk,
  getFactionStanding,
  getXpForLevel,
} from './craviaCanon.ts';

describe('Between Lives + CRAVIA AI canon integrity', () => {
  it('matches canonical counts from the master PDF', () => {
    assert.equal(BETWEEN_LIVES_META.maxLevel, 100);
    assert.equal(BETWEEN_LIVES_META.elBiemySignatureColor, '#FF0055');
    assert.equal(BETWEEN_LIVES_DISTRICTS.length, 6);
    assert.equal(SPECIAL_DIVISIONS.length, 5);
    assert.equal(SUPPORTED_LANGUAGES.filter((l) => l.status === 'base').length, 8);
    assert.equal(SUPPORTED_LANGUAGES.filter((l) => l.status === 'futuro').length, 1);
    assert.equal(NETWORK_MODES.length, 2);
    assert.equal(ADRENALINE_PROTOCOL_LAYERS.length, 3);
    assert.equal(MAIN_QUEST_CHAPTERS.length, 8);
    assert.equal(EL_BIEMY_QUESTS.length, 5);
    assert.equal(GLOBAL_EVENTS.length, 4);
    assert.equal(PITCH_DECK_SLIDES.length, 8);
    assert.equal(ROADMAP_12_MONTHS.length, 12);
    assert.equal(DIEGETIC_CHECKPOINTS.length, 3);
    assert.deepEqual(CRAVIA_PROPERTY_TYPES, ['T2', 'T3', 'T4', 'T5', 'T6']);
    assert.equal(CRAVIA_MARTIAL_ARTS.length, 6);
    assert.equal(CRAVIA_FACTIONS.length, 6);
    assert.ok(CRAVIA_FACTIONS.some((f) => f.id === 'ordem_da_fenda' && f.secretLinkToFenda));
  });
});

describe('Progression curve (levels 1–100)', () => {
  it('is strictly monotonic from level 1 to 100', () => {
    assert.equal(getXpForLevel(1), 0);
    for (let lvl = 2; lvl <= 100; lvl += 1) {
      assert.ok(getXpForLevel(lvl) > getXpForLevel(lvl - 1), `Level ${lvl} XP must exceed level ${lvl - 1}`);
    }
    assert.equal(getXpForLevel(0), 0);
    assert.equal(getXpForLevel(999), getXpForLevel(100));
  });

  it('computes level boundaries and caps safely at 100', () => {
    const neg = computeLevelFromXp(-500);
    assert.equal(neg.level, 1);
    assert.equal(neg.progressPct, 0);

    const zero = computeLevelFromXp(0);
    assert.equal(zero.level, 1);
    assert.equal(zero.currentLevelXp, 0);

    const exactL5 = computeLevelFromXp(getXpForLevel(5));
    assert.equal(exactL5.level, 5);
    assert.equal(exactL5.currentLevelXp, 0);
    assert.equal(exactL5.progressPct, 0);

    const beforeL5 = computeLevelFromXp(getXpForLevel(5) - 1);
    assert.equal(beforeL5.level, 4);
    assert.ok(beforeL5.progressPct > 0 && beforeL5.progressPct <= 100);

    const max = computeLevelFromXp(getXpForLevel(100) + 500000);
    assert.equal(max.level, 100);
    assert.equal(max.nextLevelXp, 0);
    assert.equal(max.progressPct, 100);
  });
});

describe('Hunter contract gating', () => {
  it('validates slots, level and invalid inputs', () => {
    assert.equal(canAcceptHunterContract(0, 3, 10, 5).allowed, true);
    assert.equal(canAcceptHunterContract(3, 3, 20, 5).allowed, false);
    assert.equal(canAcceptHunterContract(1, 3, 4, 5).allowed, false);
    assert.equal(canAcceptHunterContract(0, 0, 10, 1).allowed, false);
    assert.equal(canAcceptHunterContract(-1, 3, 10, 1).allowed, false);
  });
});

describe('Fenda anomaly risk evaluation', () => {
  it('scores calm daylight lower than 03:00 fog with high audacia', () => {
    const calm = evaluateFendaRisk({ hour: 13, weather: 'sol', audacia: 5, ordemDaFendaRep: 70 });
    assert.equal(calm.level, 'baixo');
    assert.ok(calm.score >= 0 && calm.score <= 100);

    const peak = evaluateFendaRisk({ hour: 3, weather: 'nevoeiro', audacia: 85, ordemDaFendaRep: -60 });
    assert.equal(peak.level, 'critico');
    assert.equal(peak.score, 100);
    assert.ok(peak.triggers.includes('Janela das 3:33'));
    assert.ok(peak.triggers.includes('Nevoeiro anómalo'));
  });
});

describe('Faction standing thresholds', () => {
  it('maps reputation across every boundary', () => {
    assert.equal(getFactionStanding(-100), 'hostil');
    assert.equal(getFactionStanding(-40), 'hostil');
    assert.equal(getFactionStanding(-39), 'desconfiado');
    assert.equal(getFactionStanding(-10), 'desconfiado');
    assert.equal(getFactionStanding(-9), 'neutro');
    assert.equal(getFactionStanding(24), 'neutro');
    assert.equal(getFactionStanding(25), 'aliado');
    assert.equal(getFactionStanding(69), 'aliado');
    assert.equal(getFactionStanding(70), 'devoto');
    assert.equal(getFactionStanding(150), 'devoto');
  });
});

describe('Vertical slice progress', () => {
  it('handles empty, 0%, partial and 100% states', () => {
    assert.deepEqual(computeVerticalSliceProgress([]), {
      doneCount: 0,
      totalCount: 0,
      pct: 0,
      nextMilestone: null,
    });

    const items = [
      { id: 'a', label: 'Primeiro', done: true },
      { id: 'b', label: 'Segundo', done: false },
    ];
    assert.deepEqual(computeVerticalSliceProgress(items), {
      doneCount: 1,
      totalCount: 2,
      pct: 50,
      nextMilestone: 'Segundo',
    });

    const doneAll = items.map((i) => ({ ...i, done: true }));
    assert.deepEqual(computeVerticalSliceProgress(doneAll), {
      doneCount: 2,
      totalCount: 2,
      pct: 100,
      nextMilestone: null,
    });
  });
});

describe('Markdown and JSON blueprint builders', () => {
  it('emits complete CRAVIA AI markdown and valid JSON', () => {
    const md = buildCraviaUniversoMarkdown();
    assert.ok(md.includes('CRAVIA AI'));
    assert.ok(md.includes('Bairro das Marés'));
    assert.ok(md.includes('Ordem da Fenda'));
    assert.ok(md.includes('Krav Maga'));
    assert.ok(md.includes('Níveis 1 a 100'));

    const parsed = JSON.parse(buildCraviaBlueprintJson());
    assert.equal(parsed.districts.length, 6);
    assert.equal(parsed.factions.length, 6);
    assert.equal(parsed.martialArts.length, 6);
    assert.equal(parsed.meta.maxLevel, 100);
  });
});
