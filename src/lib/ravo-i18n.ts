export type Locale = 'pt-PT' | 'en';

export const DEFAULT_LOCALE: Locale = 'pt-PT';

const PT_DICT: Record<string, string> = {
  'brand.slogan': 'Engenharia inteligente, onde estiveres.',
  'nav.projects': 'Projetos',
  'nav.assistant': 'Assistente',
  'nav.roadmap': 'Rigor & Mapa',
  'nav.usage': 'Consumo',
  'nav.security': 'Segurança',
  'nav.costs': 'Custos',
  'nav.projectsShort': 'Projetos',
  'nav.assistantShort': 'Assist.',
  'nav.roadmapShort': 'Mapa',
  'nav.usageShort': 'Consumo',
  'nav.securityShort': 'Shield',
  'nav.costsShort': 'Custos',
  'action.voice': 'Voz',
  'action.logout': 'Terminar sessão',
  'action.themeLight': 'Tema claro',
  'action.themeDark': 'Tema escuro',
  'account.planLabel': 'Plano',
  'honesty.based_on_local': 'Baseado em dados locais',
  'honesty.suggestion': 'Sugestão',
  'honesty.planned_not_implemented': 'Planeado, não implementado',
  'quota.transparentRule': 'Repetições e builds falhados não descontam quota.',
};

const EN_DICT: Record<string, string> = {
  'brand.slogan': 'Smart engineering, wherever you are.',
  'nav.projects': 'Projects',
  'nav.assistant': 'Assistant',
  'nav.roadmap': 'Rigor & Map',
  'nav.usage': 'Usage',
  'nav.security': 'Security',
  'nav.costs': 'Costs',
  'nav.projectsShort': 'Projects',
  'nav.assistantShort': 'Assist.',
  'nav.roadmapShort': 'Map',
  'nav.usageShort': 'Usage',
  'nav.securityShort': 'Shield',
  'nav.costsShort': 'Costs',
  'action.voice': 'Voice',
  'action.logout': 'Sign out',
  'action.themeLight': 'Light theme',
  'action.themeDark': 'Dark theme',
  'account.planLabel': 'Plan',
  'honesty.based_on_local': 'Based on local data',
  'honesty.suggestion': 'Suggestion',
  'honesty.planned_not_implemented': 'Planned, not implemented',
  'quota.transparentRule': 'Retries and failed builds do not consume quota.',
};

export const I18N_DICTIONARIES: Record<Locale, Record<string, string>> = {
  'pt-PT': PT_DICT,
  en: EN_DICT,
};

export function translate(locale: Locale, key: string): string {
  const dict = I18N_DICTIONARIES[locale];
  if (dict && Object.prototype.hasOwnProperty.call(dict, key)) {
    return dict[key];
  }
  // Always fall back to pt-PT, then raw key
  if (Object.prototype.hasOwnProperty.call(PT_DICT, key)) {
    return PT_DICT[key];
  }
  return key;
}

export function normalizeLocale(raw: string | null | undefined): Locale {
  if (!raw) return DEFAULT_LOCALE;
  const lower = raw.toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  return 'pt-PT';
}
