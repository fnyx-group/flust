import { MS_PER_DAY, type Timestamp } from '@/domain/time';

export type HelpCountry =
  | 'FR'
  | 'BE'
  | 'CH'
  | 'CA'
  | 'US'
  | 'GB'
  | 'IE'
  | 'LU'
  | 'MC'
  | 'DE'
  | 'ES'
  | 'IT'
  | 'NL'
  | 'PT'
  | 'MX'
  | 'BR'
  | 'CO'
  | 'AT'
  | 'AR'
  | 'CL'
  | 'PE';
export type HelpRegion = HelpCountry | 'other';

// Every region of the country picker, which sorts the countries by name and puts "other" last.
export const HELP_REGIONS: readonly HelpRegion[] = [
  'FR',
  'BE',
  'CH',
  'CA',
  'US',
  'GB',
  'IE',
  'LU',
  'MC',
  'DE',
  'ES',
  'IT',
  'NL',
  'PT',
  'MX',
  'BR',
  'CO',
  'AT',
  'AR',
  'CL',
  'PE',
  'other',
];

export type HelpAction = 'call' | 'text';

export type HelpEntryId =
  | 'fr3114'
  | 'fr15'
  | 'fr112'
  | 'fr114'
  | 'be0800'
  | 'be1813'
  | 'be112'
  | 'be101'
  | 'ch143'
  | 'ch144'
  | 'ch117'
  | 'ch112'
  | 'ca988'
  | 'ca911'
  | 'us988'
  | 'us911'
  | 'gbSamaritans'
  | 'gb999'
  | 'gb112'
  | 'ieSamaritans'
  | 'ie112'
  | 'ie999'
  | 'luSosDetresse'
  | 'lu112'
  | 'mc17'
  | 'mc18'
  | 'mc112'
  | 'deTelefonSeelsorge'
  | 'de112'
  | 'es024'
  | 'es112'
  | 'itTelefonoAmico'
  | 'it112'
  | 'nl113'
  | 'nl112'
  | 'pt112'
  | 'mxLineaDeLaVida'
  | 'mx911'
  | 'brCvv'
  | 'br192'
  | 'co106'
  | 'co123'
  | 'atTelefonSeelsorge'
  | 'at112'
  | 'at144'
  | 'ar0800'
  | 'ar911'
  | 'cl4141'
  | 'cl131'
  | 'cl133'
  | 'pe113'
  | 'pe106'
  | 'pe105'
  | 'eu112'
  | 'fallback112';

// Names and details are translations keyed by id. Each entry keeps the official pages that state
// its number and what it offers, and the day they were last read, so the list is reviewed.
export type HelpEntry = {
  id: HelpEntryId;
  kind: 'listen' | 'emergency';
  // As the service writes it: digits, grouped with spaces, after a star for one of them.
  display: string;
  // None for a number that only the person can dial: an iPhone does not dial a link with a star.
  actions: readonly HelpAction[];
  sources: readonly string[];
  checkedOn: string;
  // Device regions mapped to this country where no official page confirms the number: it is
  // left out there.
  unconfirmedIn: readonly string[];
};

export type HelpDirectory = { url: string; sources: readonly string[]; checkedOn: string };

const CHECKED_ON = '2026-11-16';
const SERVICE_PUBLIC = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F33954';
const EU_112 = 'https://digital-strategy.ec.europa.eu/en/policies/112';
const GOV_UK_999 = 'https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers';
const GARDA = 'https://www.garda.ie/en/contact-us/useful-contact-numbers/';
const BE_112 = 'https://www.112.be/';
const CH_POLICE = 'https://www.ch.ch/fr/police';
// The health ministry's emergency pages for each overseas department; none was found for Mayotte.
const SANTE_OVERSEAS = [
  'https://www.sante.fr/node/1184266',
  'https://www.sante.fr/node/1285437',
  'https://www.sante.fr/node/7063615',
  'https://www.sante.fr/urgences-les-numeros-utiles-la-reunion',
];

// The countries added in V0.3 were checked on this day.
const CHECKED_ON_V03 = '2026-12-14';
// Austria, Argentina, Chile and Peru were checked on this day.
const CHECKED_ON_V04 = '2026-12-31';
const MONACO_SANTE =
  'https://www.monacosante.mc/en/emergency-contact-numbers/emergency-contact-numbers';

const AUSTRIA_EMERGENCY = 'https://www.gesundheit.gv.at/service/notruf.html';
// The library of the Congress of Chile, July 2025.
const CHILE_CONGRESS_STUDY =
  'https://obtienearchivo.bcn.cl/obtienearchivo?id=repositorio%2F10221%2F37439%2F1%2FBCN__sistema_de_atencion_de_urgencia__Chile__Argentina__FINAL.pdf';

type EntryOptions = {
  actions?: readonly HelpAction[];
  unconfirmedIn?: readonly string[];
  checkedOn?: string;
};

function entry(
  id: HelpEntryId,
  kind: HelpEntry['kind'],
  display: string,
  sources: readonly string[],
  { actions = ['call'], unconfirmedIn = [], checkedOn = CHECKED_ON }: EntryOptions = {},
): HelpEntry {
  return { id, kind, display, actions, sources, checkedOn, unconfirmedIn };
}

function entryV03(
  id: HelpEntryId,
  kind: HelpEntry['kind'],
  display: string,
  sources: readonly string[],
): HelpEntry {
  return entry(id, kind, display, sources, { checkedOn: CHECKED_ON_V03 });
}

function entryV04(
  id: HelpEntryId,
  kind: HelpEntry['kind'],
  display: string,
  sources: readonly string[],
  actions: readonly HelpAction[] = ['call'],
): HelpEntry {
  return entry(id, kind, display, sources, { actions, checkedOn: CHECKED_ON_V04 });
}

const COUNTRY_ENTRIES: Record<HelpCountry, readonly HelpEntry[]> = {
  // 3114.fr states it answers "en métropole et outre-mer", and 112 holds everywhere in the
  // European Union, the overseas departments included. 15 and 114 are confirmed for each overseas
  // department by its own page, except Mayotte.
  FR: [
    entry('fr3114', 'listen', '3114', ['https://3114.fr/']),
    entry('fr15', 'emergency', '15', [SERVICE_PUBLIC, ...SANTE_OVERSEAS], {
      unconfirmedIn: ['YT'],
    }),
    entry('fr112', 'emergency', '112', [SERVICE_PUBLIC, EU_112]),
    entry('fr114', 'emergency', '114', [SERVICE_PUBLIC, ...SANTE_OVERSEAS], {
      actions: ['text'],
      unconfirmedIn: ['YT'],
    }),
  ],
  BE: [
    entry('be0800', 'listen', '0800 32 123', [
      'https://www.preventionsuicide.be/la-ligne-decoute-0800-32-123',
    ]),
    entry('be1813', 'listen', '1813', ['https://www.zelfmoord1813.be/']),
    entry('be112', 'emergency', '112', [BE_112]),
    entry('be101', 'emergency', '101', [BE_112]),
  ],
  CH: [
    // The cost of a call is on the ch.ch page, not on 143.ch.
    entry('ch143', 'listen', '143', ['https://www.143.ch/fr', CH_POLICE]),
    entry('ch144', 'emergency', '144', [CH_POLICE]),
    entry('ch117', 'emergency', '117', [CH_POLICE]),
    entry('ch112', 'emergency', '112', [CH_POLICE]),
  ],
  CA: [
    entry(
      'ca988',
      'listen',
      '988',
      ['https://988.ca/get-help/what-to-expect', 'https://988.ca/fr'],
      {
        actions: ['call', 'text'],
      },
    ),
    // The CRTC states 911 reaches almost all subscribers, not all: where it does not, such as in
    // Nunavut, emergency services have a normal telephone number.
    entry('ca911', 'emergency', '911', [
      'https://crtc.gc.ca/eng/phone/911/can.htm',
      'https://crtc.gc.ca/fra/phone/911/can.htm',
    ]),
  ],
  US: [
    entry('us988', 'listen', '988', ['https://988lifeline.org/'], { actions: ['call', 'text'] }),
    entry('us911', 'emergency', '911', ['https://www.usa.gov/report-crime']),
  ],
  GB: [
    entry('gbSamaritans', 'listen', '116 123', [
      'https://www.samaritans.org/how-we-can-help/contact-samaritan/',
    ]),
    entry('gb999', 'emergency', '999', [GOV_UK_999]),
    entry('gb112', 'emergency', '112', [GOV_UK_999]),
  ],
  IE: [
    entry('ieSamaritans', 'listen', '116 123', ['https://www.samaritans.org/ireland/']),
    entry('ie112', 'emergency', '112', [GARDA]),
    entry('ie999', 'emergency', '999', [GARDA]),
  ],
  // The service's page gives the hours and that the call is anonymous, not its cost.
  LU: [
    entryV03('luSosDetresse', 'listen', '45 45 45', ['https://454545.lu/notre-offre/telephone/']),
    entryV03('lu112', 'emergency', '112', [EU_112]),
  ],
  // MonacoSanté, the principality's health site, lists 17 for the police, and 18 or 112 for the
  // fire brigade. No official page of Monaco was found for a listening line.
  MC: [
    entryV03('mc18', 'emergency', '18', [MONACO_SANTE]),
    entryV03('mc112', 'emergency', '112', [MONACO_SANTE]),
    entryV03('mc17', 'emergency', '17', [MONACO_SANTE]),
  ],
  DE: [
    entryV03('deTelefonSeelsorge', 'listen', '0800 111 0 111', [
      'https://www.telefonseelsorge.de/',
    ]),
    entryV03('de112', 'emergency', '112', [EU_112]),
  ],
  ES: [
    entryV03('es024', 'listen', '024', ['https://www.sanidad.gob.es/linea024/home.htm']),
    entryV03('es112', 'emergency', '112', [EU_112, 'https://www.sanidad.gob.es/linea024/home.htm']),
  ],
  // The service's page gives the hours, not the cost of the call.
  IT: [
    entryV03('itTelefonoAmico', 'listen', '02 2327 2327', ['https://www.telefonoamico.it/']),
    entryV03('it112', 'emergency', '112', [EU_112]),
  ],
  // 113 answers calls from within the Netherlands only, as its English section says.
  NL: [
    entryV03('nl113', 'listen', '113', [
      'https://www.113.nl/',
      'https://www.113.nl/heb-je-nu-hulp-nodig/hulplijn',
    ]),
    entryV03('nl112', 'emergency', '112', [EU_112]),
  ],
  // The national suicide prevention line, 1411, has an official page that gives neither its hours
  // nor its cost, so only 112 is listed.
  PT: [entryV03('pt112', 'emergency', '112', [EU_112])],
  // The 9-1-1 site of the government calls it the single emergency number, and a draft standard in
  // the Official Journal of the Federation the single number harmonized at the national level.
  MX: [
    entryV03('mxLineaDeLaVida', 'listen', '800 911 2000', [
      'https://www.gob.mx/conasama/articulos/linea-de-la-vida-800-911-2000',
    ]),
    entryV03('mx911', 'emergency', '911', [
      'https://www.gob.mx/911/articulos/primera-etapa-de-implementacion-del-numero-unico-de-emergencias-9-1-1',
      'https://dof.gob.mx/normasOficiales/8396/seeco11_C/seeco11_C.html',
    ]),
  ],
  BR: [
    entryV03('brCvv', 'listen', '188', ['https://cvv.org.br/']),
    entryV03('br192', 'emergency', '192', [
      'https://www.gov.br/saude/pt-br/composicao/saes/samu-192',
    ]),
  ],
  // The national police lists 123 as its line for help and emergencies.
  CO: [
    entryV03('co106', 'listen', '106', [
      'https://minsalud.gov.co/salud/publica/salud-mental/Paginas/linea-106.aspx',
    ]),
    entryV03('co123', 'emergency', '123', ['https://www.policia.gov.co/']),
  ],
  AT: [
    entryV04('atTelefonSeelsorge', 'listen', '142', [
      'https://www.telefonseelsorge.at/',
      'https://www.gesundheit.gv.at/leben/suizidpraevention/anlaufstellen/notrufnummern.html',
    ]),
    entryV04('at112', 'emergency', '112', [EU_112, AUSTRIA_EMERGENCY]),
    entryV04('at144', 'emergency', '144', [AUSTRIA_EMERGENCY]),
  ],
  // The government's page names 911 the national emergency center, for an ambulance or the police,
  // but the law only invites each province to join, and Santa Fe counts 90 % of its own covered. 107,
  // the ambulance alone, is given for the city and part of the province of Buenos Aires only.
  AR: [
    entryV04('ar0800', 'listen', '0800 999 0091', [
      'https://www.argentina.gob.ar/dispositivo-0800',
      'https://www.argentina.gob.ar/node/513585',
    ]),
    entryV04('ar911', 'emergency', '911', [
      'https://www.argentina.gob.ar/tema/emergencias',
      'https://www.argentina.gob.ar/normativa/nacional/norma-65412/texto',
      'https://www.santafe.gov.ar/noticias/noticia/287090/',
    ]),
  ],
  // The state's pages give *4141 for mobile phones, and none says that it answers without the star.
  CL: [
    entryV04(
      'cl4141',
      'listen',
      '*4141',
      [
        'https://www.crececontigo.gob.cl/noticias/no-estas-solo-no-estas-sola-ministerio-de-salud-tiene-disponible-el-fono-4141-linea-prevencion-del-suicidio/',
        'https://www.injuv.gob.cl/personas/noticias/conversar-nos-cuida-minsal-presenta-guia-ciudadana-para-la-prevencion-del-suicidio',
        'https://www.isl.gob.cl/wp-content/uploads/2026/01/5-FICHA-LI%CC%81NEAS-CONTACTOS-Y-SERVICIOS-DE-APOYO-EN-SALUD-MENTAL-EN-CHILE.pdf',
      ],
      [],
    ),
    entryV04('cl131', 'emergency', '131', [CHILE_CONGRESS_STUDY]),
    entryV04('cl133', 'emergency', '133', [
      CHILE_CONGRESS_STUDY,
      'https://chile.travel/en/good-to-know/safety-precautions/',
    ]),
  ],
  // From Andina, the state's news agency, which reports the ministries. Its article on SAMU counts
  // 23 regions, not all of them, while 105 answers in the whole country.
  PE: [
    entryV04('pe113', 'listen', '113', [
      'https://andina.pe/agencia/noticia-dia-de-salud-mental-importancia-buscar-ayuda-antes-tocar-fondo-1095382.aspx',
      'https://andina.pe/agencia/noticia-prevencion-del-suicidio-minsa-y-google-fortalecen-alianza-para-brindar-ayuda-inmediata-1083529.aspx',
    ]),
    entryV04('pe106', 'emergency', '106', [
      'https://andina.pe/agencia/noticia-en-caso-emergencia-como-opera-servicio-gratuito-del-samu-el-peru-1040231.aspx',
    ]),
    entryV04('pe105', 'emergency', '105', [
      'https://andina.pe/agencia/noticia-ministro-astudillo-inspecciona-central-emergencia-105-para-fortalecer-seguridad-1086881.aspx',
    ]),
  ],
};

const LISTED_COUNTRIES: ReadonlySet<string> = new Set(Object.keys(COUNTRY_ENTRIES));

const EU_EMERGENCY = entry('eu112', 'emergency', '112', [EU_112]);
const FALLBACK_EMERGENCY = entry('fallback112', 'emergency', '112', [EU_112]);

export const HELP_DIRECTORY: HelpDirectory = {
  url: 'https://findahelpline.com',
  sources: ['https://findahelpline.com/'],
  checkedOn: CHECKED_ON,
};

// Every entry, for the review test.
export const ALL_HELP_ENTRIES: readonly HelpEntry[] = [
  ...Object.values(COUNTRY_ENTRIES).flat(),
  EU_EMERGENCY,
  FALLBACK_EMERGENCY,
];

// The overseas departments use the French numbers, less those no official page confirms there.
const FRENCH_REGIONS = new Set(['FR', 'GP', 'MQ', 'GF', 'RE', 'YT']);

// Member states of the European Union, where 112 is the official emergency number, and Saint-Martin,
// which is part of the Union under its own region code.
const EU_REGIONS = new Set([
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'HU',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MF',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
]);

function normalize(regionCode: string | null | undefined): string {
  return (regionCode ?? '').trim().toUpperCase();
}

function isListedCountry(code: string): code is HelpCountry {
  return LISTED_COUNTRIES.has(code);
}

export function helpRegionFor(regionCode: string | null | undefined): HelpRegion {
  const code = normalize(regionCode);
  if (FRENCH_REGIONS.has(code)) return 'FR';
  return isListedCountry(code) ? code : 'other';
}

// The device region still matters. A listed country leaves out the numbers no official page
// confirms for that region. For "other", 112 is named as the official number only when the device
// itself is set to an unlisted member of the European Union: someone whose device is set to a
// listed country and who picks "other" is somewhere else, perhaps outside the Union, and needs the
// local number as the way out.
export function helpEntries(
  region: HelpRegion,
  deviceRegion: string | null | undefined,
): readonly HelpEntry[] {
  const code = normalize(deviceRegion);
  if (region !== 'other') {
    return COUNTRY_ENTRIES[region].filter((entry) => !entry.unconfirmedIn.includes(code));
  }
  const unlistedEu = helpRegionFor(code) === 'other' && EU_REGIONS.has(code);
  return [unlistedEu ? EU_EMERGENCY : FALLBACK_EMERGENCY];
}

export function dialUrl(helpEntry: HelpEntry, action: HelpAction): string {
  const scheme = action === 'call' ? 'tel' : 'sms';
  return `${scheme}:${digitsOf(helpEntry.display)}`;
}

const CALLING_CODES: Record<HelpCountry, string> = {
  FR: '33',
  BE: '32',
  CH: '41',
  CA: '1',
  US: '1',
  GB: '44',
  IE: '353',
  LU: '352',
  MC: '377',
  DE: '49',
  ES: '34',
  IT: '39',
  NL: '31',
  PT: '351',
  MX: '52',
  BR: '55',
  CO: '57',
  AT: '43',
  AR: '54',
  CL: '56',
  PE: '51',
};

// Every way to dial the numbers of the list, digits only: as the service writes them, and after the
// code of their country, with their first 0 or without it. A star is left out: without it too, the
// number is not the one of a person.
const LOCAL_HELP_NUMBERS = new Set(ALL_HELP_ENTRIES.map(({ display }) => bareDigits(display)));
const INTERNATIONAL_HELP_NUMBERS = new Set(
  HELP_REGIONS.filter((region) => region !== 'other').flatMap((country) =>
    COUNTRY_ENTRIES[country].flatMap(({ display }) => {
      const digits = bareDigits(display);
      return [digits, digits.replace(/^0/, '')].map((number) => CALLING_CODES[country] + number);
    }),
  ),
);

function digitsOf(display: string): string {
  return display.replace(/ /g, '');
}

function bareDigits(display: string): string {
  return digitsOf(display).replace(/\*/g, '');
}

// Whether this is one of the numbers of the list, in any country: digits, after a + or not.
export function isHelpNumber(dialed: string): boolean {
  if (LOCAL_HELP_NUMBERS.has(dialed)) return true;
  const international = /^(?:\+|00)(\d+)$/.exec(dialed)?.[1];
  return international !== undefined && INTERNATIONAL_HELP_NUMBERS.has(international);
}

export const REVIEW_MAX_DAYS = 400;

// A calendar day, YYYY-MM-DD, as a UTC timestamp, or null when it is not a real day.
export function checkedOnTime(checkedOn: string): Timestamp | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkedOn);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? time : null;
}

export function reviewDue(checkedOn: string, now: Timestamp): boolean {
  const time = checkedOnTime(checkedOn);
  return time === null || now - time > REVIEW_MAX_DAYS * MS_PER_DAY;
}

// The oldest check of a list, which the screen shows: the list is as current as its oldest entry.
export function oldestCheck(checks: readonly { checkedOn: string }[]): string | null {
  return checks.reduce<string | null>(
    (oldest, { checkedOn }) => (oldest === null || checkedOn < oldest ? checkedOn : oldest),
    null,
  );
}
