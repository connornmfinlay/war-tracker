import type { Severity, Theatre } from './types';

const WAR_TERMS = [
  'war', 'wartime', 'military', 'troops', 'soldiers?', 'army', 'navy', 'air ?force',
  'air ?strikes?', 'strikes?', 'missiles?', 'rockets?', 'drones?', 'uavs?', 'shelling',
  'artillery', 'bomb(?:s|ing|ed)?', 'explosions?', 'blasts?', 'killed', 'casualties',
  'wounded', 'ceasefire', 'truce', 'invasion', 'invade[sd]?', 'offensive', 'front ?line',
  'combat', 'battle', 'clashes', 'militants?', 'militia', 'rebels?', 'insurgents?',
  'hostages?', 'sirens?', 'interceptors?', 'air defen[cs]e', 'idf', 'hamas', 'hezbollah',
  'houthis?', 'irgc', 'jihadists?', 'paramilitary', 'rsf', 'm23', 'al-shabaab', 'boko haram',
  'nato', 'warships?', 'frigate', 'tanks?', 'raids?', 'gunfire', 'gunmen', 'massacre',
  'airspace', 'escalation', 'mobili[sz]ation', 'evacuat(?:e|ion|ed)',
];
const WAR_RE = new RegExp(`\\b(?:${WAR_TERMS.join('|')})\\b`, 'i');

const HIGH_RE =
  /\b(?:breaking|air ?strikes?|missiles?|ballistic|rockets?|drone (?:attack|strike)s?|explosions?|sirens?|red alert|air raid|shelling|killed|interceptions?|intercepted|barrage|invasion|massacre)\b|⚡|🚨|‼️/i;

interface TheatreDef {
  id: Theatre;
  label: string;
  color: string;
  lat: number;
  lng: number;
  terms: string[];
}

export const THEATRES: TheatreDef[] = [
  {
    id: 'mideast', label: 'Middle East', color: '#4ea1ff', lat: 32.5, lng: 36.5,
    terms: ['israel', 'israeli', 'idf', 'gaza', 'hamas', 'hezbollah', 'lebanon', 'lebanese',
      'west bank', 'jenin', 'nablus', 'iran', 'iranian', 'tehran', 'irgc', 'syria', 'syrian',
      'damascus', 'iraq', 'iraqi', 'baghdad', 'jerusalem', 'tel aviv', 'haifa', 'beirut',
      'netanyahu', 'khamenei', 'rafah', 'khan younis', 'golan', 'judea', 'samaria'],
  },
  {
    id: 'ukraine', label: 'Ukraine–Russia', color: '#f5c542', lat: 48.5, lng: 35,
    terms: ['ukraine', 'ukrainian', 'russia', 'russian', 'kyiv', 'kiev', 'kharkiv', 'donetsk',
      'luhansk', 'donbas', 'zaporizhzhia', 'kherson', 'crimea', 'kursk', 'odesa', 'odessa',
      'belgorod', 'pokrovsk', 'zelensky', 'zelenskyy', 'putin', 'kremlin', 'moscow', 'dnipro',
      'sumy', 'bakhmut', 'kupiansk', 'black sea fleet'],
  },
  {
    id: 'redsea', label: 'Yemen / Red Sea', color: '#ff8a3d', lat: 15, lng: 43,
    terms: ['yemen', 'yemeni', 'houthi', 'houthis', 'red sea', 'bab el-mandeb', 'bab al-mandab',
      'aden', 'sanaa', "sana'a", 'hodeidah', 'ukmto', 'gulf of aden'],
  },
  {
    id: 'sudan', label: 'Sudan', color: '#c77dff', lat: 15.5, lng: 30,
    terms: ['sudan', 'sudanese', 'rsf', 'rapid support forces', 'khartoum', 'darfur',
      'el fasher', 'el-fasher', 'omdurman', 'kordofan', 'port sudan'],
  },
  {
    id: 'africa', label: 'Africa', color: '#2ec4b6', lat: 8, lng: 15,
    terms: ['mali', 'burkina faso', 'niger', 'sahel', 'nigeria', 'boko haram', 'somalia',
      'al-shabaab', 'ethiopia', 'tigray', 'amhara', 'congo', 'drc', 'm23', 'goma', 'kivu',
      'mozambique', 'cabo delgado', 'libya', 'chad', 'cameroon', 'south sudan'],
  },
  {
    id: 'asia', label: 'Asia', color: '#80ed99', lat: 25, lng: 88,
    terms: ['myanmar', 'burma', 'junta', 'rakhine', 'arakan army', 'kashmir', 'pakistan',
      'pakistani', 'afghanistan', 'taliban', 'india', 'indian army', 'taiwan', 'pla',
      'south china sea', 'north korea', 'pyongyang', 'thailand', 'cambodia', 'balochistan'],
  },
  {
    id: 'americas', label: 'Americas', color: '#ff5d8f', lat: 12, lng: -75,
    terms: ['haiti', 'port-au-prince', 'venezuela', 'venezuelan', 'colombia', 'cartel',
      'caribbean', 'ecuador', 'mexico'],
  },
  { id: 'other', label: 'Other', color: '#9aa4b2', lat: 0, lng: 0, terms: [] },
];

export const THEATRE_BY_ID = Object.fromEntries(THEATRES.map((t) => [t.id, t])) as Record<
  Theatre,
  TheatreDef
>;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const THEATRE_RES = THEATRES.filter((t) => t.terms.length).map((t) => ({
  id: t.id,
  re: new RegExp(`\\b(?:${t.terms.map(escape).join('|')})\\b`, 'gi'),
}));

export function isWarRelated(text: string): boolean {
  return WAR_RE.test(text);
}

/** Picks the theatre whose place/actor names appear most often. Ties go to the earlier one. */
export function theatreOf(text: string): Theatre {
  let best: Theatre = 'other';
  let bestScore = 0;
  for (const { id, re } of THEATRE_RES) {
    const score = text.match(re)?.length ?? 0;
    if (score > bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
}

export function severityOf(text: string): Severity {
  return HIGH_RE.test(text) ? 'high' : 'normal';
}
