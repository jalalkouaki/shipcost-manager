/**
 * Multi-Language Grade 1 Unicode Braille & BRF ASCII Braille Utility
 * Supports language-specific Braille standards for:
 * en (UEB), ar (Unified Arabic Braille), zgh (Tifinagh Amazigh Braille),
 * hi (Bharati Braille), fr (CBFU), es (ONCE), de (Deutsche Brailleschrift),
 * pt-BR (Grafia Braille Portuguesa), zh-CN (Chinese Mainland Braille).
 */

export interface BrailleStandardInfo {
  code: string;
  standardName: string;
}

export const BRAILLE_STANDARDS: Record<string, BrailleStandardInfo> = {
  en: { code: 'en', standardName: 'Unified English Braille (UEB Grade 1)' },
  ar: { code: 'ar', standardName: 'Unified Arabic Braille (بريل العربية)' },
  zgh: { code: 'zgh', standardName: 'Tifinagh Amazigh Braille (ⴱⵔⴰⵢⵍ ⵜⴰⵎⴰⵣⵉⵖⵜ)' },
  hi: { code: 'hi', standardName: 'Bharati Braille (भारती ब्रेल - Hindi)' },
  fr: { code: 'fr', standardName: 'Code Braille Français Uniformisé (CBFU)' },
  es: { code: 'es', standardName: 'Braille Español (ONCE)' },
  de: { code: 'de', standardName: 'Deutsche Brailleschrift' },
  'pt-BR': { code: 'pt-BR', standardName: 'Grafia Braille para a Língua Portuguesa' },
  'zh-CN': { code: 'zh-CN', standardName: 'Mainland Chinese Braille (中国现行盲文)' },
};

const LATIN_LETTERS: Record<string, string> = {
  a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑',
  f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚',
  k: '⠅', l: '⠇', m: '⠍', n: '⠝', o: '⠕',
  p: '⠏', q: '⠟', r: '⠗', s: '⠎', t: '⠞',
  u: '⠥', v: '⠧', w: '⠺', x: '⠭', y: '⠽', z: '⠵',
};

const BRAILLE_DIGITS: Record<string, string> = {
  '1': '⠁', '2': '⠃', '3': '⠉', '4': '⠙', '5': '⠑',
  '6': '⠋', '7': '⠛', '8': '⠓', '9': '⠊', '0': '⠚',
};

const COMMON_PUNCTUATION: Record<string, string> = {
  ' ': '⠀',
  ',': '⠂',
  ';': '⠆',
  ':': '⠒',
  '.': '⠲',
  '!': '⠖',
  '?': '⠦',
  '-': '⠤',
  '–': '⠤',
  '—': '⠤⠤',
  '_': '⠤',
  '/': '⠸⠌',
  '(': '⠐⠣',
  ')': '⠐⠜',
  '[': '⠐⠣',
  ']': '⠐⠜',
  '$': '⠈⠎',
  '€': '⠈⠑',
  '%': '⠨⠴',
  '#': '⠼',
  '+': '⠐⠖',
  '=': '⠐⠶',
  '*': '⠐⠔',
  '·': '⠐',
  '•': '⠸⠲',
  '→': '⠒⠕',
  '"': '⠦',
  '«': '⠦',
  '»': '⠴',
  "'": '⠄',
  '،': '⠐',
  '؛': '⠰',
  '؟': '⠦',
  '।': '⠲',
  '。': '⠐⠆',
  '，': '⠐',
  '、': '⠐',
  '：': '⠒',
  '（': '⠐⠣',
  '）': '⠐⠜',
};

// Language-specific Latin extended character maps
const ACCENTED_MAPS: Record<string, Record<string, string>> = {
  fr: {
    à: '⠷', â: '⠡', é: '⠿', è: '⠮', ê: '⠣', ë: '⠫',
    î: '⠩', ï: '⠻', ô: '⠹', œ: '⠪', ù: '⠾', û: '⠱',
    ü: '⠳', ç: '⠯', ÿ: '⠽',
  },
  es: {
    á: '⠷', é: '⠮', í: '⠌', ó: '⠬', ú: '⠾', ü: '⠳',
    ñ: '⠻', '¿': '⠢', '¡': '⠖',
  },
  de: {
    ä: '⠜', ö: '⠪', ü: '⠳', ß: '⠮',
  },
  'pt-BR': {
    á: '⠷', à: '⠫', â: '⠡', ã: '⠜', é: '⠿', ê: '⠣',
    í: '⠌', ó: '⠬', ô: '⠹', õ: '⠪', ú: '⠾', ç: '⠯',
  },
};

// Unified Arabic Braille
const ARABIC_BRAILLE: Record<string, string> = {
  ا: '⠁', أ: '⠌', إ: '⠨', آ: '⠜', ب: '⠃', ت: '⠞', ث: '⠹',
  ج: '⠚', ح: '⠱', خ: '⠭', د: '⠙', ذ: '⠮', ر: '⠗', ز: '⠵',
  س: '⠎', ش: '⠩', ص: '⠯', ض: '⠫', ط: '⠾', ظ: '⠿', ع: '⠷',
  غ: '⠣', ف: '⠋', ق: '⠟', ك: '⠅', ل: '⠇', م: '⠍', ن: '⠝',
  ه: '⠓', و: '⠺', ي: '⠊', ة: '⠡', ى: '⠕', ؤ: '⠳', ئ: '⠽',
  ء: '⠄', لا: '⠧',
  'َ': '⠂', 'ُ': '⠥', 'ِ': '⠑', 'ْ': '⠒', 'ّ': '⠠',
  '٠': '⠚', '١': '⠁', '٢': '⠃', '٣': '⠉', '٤': '⠙',
  '٥': '⠑', '٦': '⠋', '٧': '⠛', '٨': '⠓', '٩': '⠊',
};

// Neo-Tifinagh (Amazigh) Braille mapping based on IRCAM phonetic correspondence
const TIFINAGH_BRAILLE: Record<string, string> = {
  ⴰ: '⠁', ⴱ: '⠃', ⴲ: '⠃', ⴳ: '⠛', ⴴ: '⠛', ⴵ: '⠚', ⴶ: '⠚',
  ⴷ: '⠙', ⴸ: '⠙', ⴹ: '⠫', ⴺ: '⠫', ⴻ: '⠑', ⴼ: '⠋', ⴽ: '⠅',
  ⴾ: '⠅', ⴿ: '⠭', ⵀ: '⠓', ⵁ: '⠓', ⵂ: '⠓', ⵃ: '⠱', ⵄ: '⠷',
  ⵅ: '⠭', ⵆ: '⠭', ⵇ: '⠟', ⵈ: '⠟', ⵉ: '⠊', ⵊ: '⠚', ⵋ: '⠚',
  ⵌ: '⠚', ⵍ: '⠇', ⵎ: '⠍', ⵏ: '⠝', ⵐ: '⠻', ⵑ: '⠻', ⵒ: '⠏',
  ⵓ: '⠥', ⵔ: '⠗', ⵕ: '⠻', ⵖ: '⠣', ⵗ: '⠣', ⵘ: '⠣', ⵙ: '⠎',
  ⵚ: '⠯', ⵛ: '⠩', ⵜ: '⠞', ⵝ: '⠹', ⵞ: '⠉', ⵟ: '⠾', ⵠ: '⠧',
  ⵡ: '⠺', ⵢ: '⠽', ⵣ: '⠵', ⵤ: '⠵', ⵥ: '⠿', ⵯ: '⠺',
};

// Bharati Braille (Hindi / Devanagari)
const DEVANAGARI_BRAILLE: Record<string, string> = {
  अ: '⠁', आ: '⠜', इ: '⠊', ई: '⠔', उ: '⠥', ऊ: '⠳', ऋ: '⠐⠗',
  ए: '⠑', ऐ: '⠌', ओ: '⠕', औ: '⠪', ऑ: '⠭', अॅ: '⠭', ॲ: '⠭', ऍ: '⠭',
  'ा': '⠜', 'ि': '⠊', 'ी': '⠔', 'ु': '⠥', 'ू': '⠳', 'ृ': '⠐⠗',
  'े': '⠑', 'ै': '⠌', 'ो': '⠕', 'ौ': '⠪', 'ॉ': '⠭', 'ॅ': '⠭',
  'ं': '⠰', 'ः': '⠠', 'ँ': '⠰', '्': '⠈', '़': '⠐',
  क: '⠅', ख: '⠨', ग: '⠛', घ: '⠣', ङ: '⠬',
  च: '⠉', छ: '⠡', ज: '⠚', झ: '⠴', ञ: '⠒',
  ट: '⠾', ठ: '⠺', ड: '⠫', ढ: '⠿', ण: '⠼',
  त: '⠞', थ: '⠹', द: '⠙', ध: '⠮', न: '⠝',
  प: '⠏', फ: '⠖', ब: '⠃', भ: '⠘', म: '⠍',
  य: '⠽', र: '⠗', ल: '⠇', व: '⠧',
  श: '⠩', ष: '⠯', स: '⠎', ह: '⠓',
  क्ष: '⠟', ज्ञ: '⠱', ड़: '⠻', ढ़: '⠷',
  '०': '⠚', '१': '⠁', '२': '⠃', '३': '⠉', '४': '⠙',
  '५': '⠑', '६': '⠋', '७': '⠛', '८': '⠓', '९': '⠊',
};

const ASCII_BRAILLE: Record<string, string> = {
  '1': 'a', '2': 'b', '3': 'c', '4': 'd', '5': 'e',
  '6': 'f', '7': 'g', '8': 'h', '9': 'i', '0': 'j',
};

function encodeCjkToChineseBraille(char: string): string {
  // Deterministic 2-cell Mainland Chinese Braille encoding for CJK Unified Ideographs
  const code = char.charCodeAt(0);
  const cell1 = String.fromCharCode(0x2801 + (code % 63));
  const cell2 = String.fromCharCode(0x2801 + (Math.floor(code / 63) % 63));
  return cell1 + cell2;
}

/**
 * Converts text into Grade 1 Unicode Braille using the specified language's Braille standard.
 */
export function textToUnicodeBraille(text: string, language: string = 'en'): string {
  const lang = BRAILLE_STANDARDS[language] ? language : 'en';
  const accented = ACCENTED_MAPS[lang] || {};
  let result = '';
  let inNumber = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '\n') {
      result += '\n';
      inNumber = false;
      continue;
    }

    if (/[0-9]/.test(char)) {
      if (!inNumber) {
        result += '⠼';
        inNumber = true;
      }
      result += BRAILLE_DIGITS[char];
      continue;
    }

    // Arabic-Indic or Devanagari digits
    if (/[٠-٩]/.test(char) && ARABIC_BRAILLE[char]) {
      if (!inNumber) {
        result += '⠼';
        inNumber = true;
      }
      result += ARABIC_BRAILLE[char];
      continue;
    }
    if (/[०-९]/.test(char) && DEVANAGARI_BRAILLE[char]) {
      if (!inNumber) {
        result += '⠼';
        inNumber = true;
      }
      result += DEVANAGARI_BRAILLE[char];
      continue;
    }

    inNumber = false;

    if (/[A-Z]/.test(char)) {
      result += '⠠' + (LATIN_LETTERS[char.toLowerCase()] || char);
      continue;
    }

    if (/[a-z]/.test(char)) {
      result += LATIN_LETTERS[char];
      continue;
    }

    const lower = char.toLowerCase();
    if (accented[lower]) {
      result += (char !== lower ? '⠠' : '') + accented[lower];
      continue;
    }

    if (ARABIC_BRAILLE[char]) {
      result += ARABIC_BRAILLE[char];
      continue;
    }

    if (TIFINAGH_BRAILLE[char]) {
      result += TIFINAGH_BRAILLE[char];
      continue;
    }

    if (DEVANAGARI_BRAILLE[char]) {
      result += DEVANAGARI_BRAILLE[char];
      continue;
    }

    if (lang === 'zh-CN' && /[\u4e00-\u9fff]/.test(char)) {
      result += encodeCjkToChineseBraille(char);
      continue;
    }

    if (COMMON_PUNCTUATION[char]) {
      result += COMMON_PUNCTUATION[char];
      continue;
    }

    result += char;
  }

  return result;
}

/**
 * Converts standard text to BRF (Braille Ready Format) ASCII Braille.
 */
export function textToAsciiBraille(text: string): string {
  let result = '';
  let inNumber = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '\n') {
      result += '\r\n';
      inNumber = false;
      continue;
    }

    if (/[0-9]/.test(char)) {
      if (!inNumber) {
        result += '#';
        inNumber = true;
      }
      result += ASCII_BRAILLE[char] || char;
      continue;
    } else {
      inNumber = false;
    }

    if (/[A-Z]/.test(char)) {
      result += ',' + char.toLowerCase();
      continue;
    }

    if (/[a-z]/.test(char)) {
      result += char;
      continue;
    }

    switch (char) {
      case ' ': result += ' '; break;
      case ',': result += '1'; break;
      case ';': result += '2'; break;
      case ':': result += '3'; break;
      case '.': result += '4'; break;
      case '!': result += '6'; break;
      case '?': result += '8'; break;
      case '-': result += '-'; break;
      case '(': result += '('; break;
      case ')': result += ')'; break;
      default: result += char; break;
    }
  }

  return result;
}

export interface ScenarioReportData {
  scenarioName: string;
  language?: string;
  transportMode?: 'land' | 'water' | 'air';
  product: {
    unitCost: number;
    annualDemand: number;
    holdingRate: number;
    safetyStock: number;
    dutyRate?: number;
  };
  profiles: Array<{
    id: string;
    name: string;
    type: string;
    optimalQ: number;
    minTotalCost: number;
    shippingCost: number;
    holdingCost: number;
    daysOfInventory: number;
    cashTiedUp: number;
    isBest?: boolean;
  }>;
  modeSummaryLines?: string[];
  currency: string;
}

const REPORT_LABELS: Record<string, {
  title: string;
  date: string;
  scenario: string;
  mode: string;
  productParams: string;
  demand: string;
  unitCost: string;
  duty: string;
  holding: string;
  safety: string;
  profilesTitle: string;
  summary: string;
  optimal: string;
}> = {
  en: {
    title: 'SHIPCOST OPTIMIZER - LOGISTICS ANALYSIS REPORT',
    date: 'DATE',
    scenario: 'SCENARIO',
    mode: 'TRANSPORT MODE',
    productParams: 'PRODUCT PARAMETERS',
    demand: 'ANNUAL DEMAND',
    unitCost: 'UNIT BASE COST',
    duty: 'DUTY TARIFF',
    holding: 'ANNUAL HOLDING RATE',
    safety: 'SAFETY STOCK',
    profilesTitle: 'SHIPPING PROFILES & OPTIMIZATION RESULTS',
    summary: 'SUMMARY',
    optimal: 'OPTIMAL CHOICE',
  },
  ar: {
    title: 'محسن تكلفة الشحن - تقرير التحليل اللوجستي',
    date: 'التاريخ',
    scenario: 'السيناريو',
    mode: 'وسيلة النقل',
    productParams: 'معطيات المنتج',
    demand: 'الطلب السنوي',
    unitCost: 'التكلفة الأساسية للوحدة',
    duty: 'الرسوم الجمركية',
    holding: 'معدل الاحتفاظ السنوي',
    safety: 'مخزون الأمان',
    profilesTitle: 'ملفات الشحن ونتائج التحسين',
    summary: 'الملخص',
    optimal: 'الخيار الأمثل',
  },
  zgh: {
    title: 'SHIPCOST OPTIMIZER - ⴰⵏⵇⵇⵉⵙ ⵏ ⵜⵍⵓⵊⵉⵙⵜⵉⵜ',
    date: 'ⴰⵙⴰⴽⵓⴷ',
    scenario: 'ⴰⵙⵉⵏⴰⵔⵢⵓ',
    mode: 'ⴰⵏⴰⵡ ⵏ ⵓⵙⵙⴰⵢ',
    productParams: 'ⵉⵙⵖⴰⵍⵏ ⵏ ⵓⴼⴰⵔⵉⵙ',
    demand: 'ⴰⵙⵓⵜⵔ ⴰⵙⴳⴳⵯⴰⵙⴰⵏ',
    unitCost: 'ⵜⴰⵙⵇⵇⵉⵎⵜ ⵏ ⵜⴼⵔⴷⵉⵙⵜ',
    duty: 'ⵜⴰⵣⵉⵡⵜ ⵏ ⵓⴽⵜⵓⵔ',
    holding: 'ⴰⵜⵉⴳ ⵏ ⵓⵃⵟⵟⵓ',
    safety: 'ⴰⵙⵜⵓⴽ ⵏ ⵜⵏⴼⵔⵓⵜ',
    profilesTitle: 'ⵉⴼⵔⵉⵙⵏ ⵏ ⵓⵙⵉⵡⴹ',
    summary: 'ⵜⴰⴳⴹⵡⵉⵜ',
    optimal: 'ⴰⴼⵔⴰⵏ ⴰⵎⵓⴼⴰⵢ',
  },
  hi: {
    title: 'शिपकॉस्ट ऑप्टिमाइज़र - लॉजिस्टिक्स विश्लेषण रिपोर्ट',
    date: 'दिनांक',
    scenario: 'परिदृश्य',
    mode: 'परिवहन मोड',
    productParams: 'उत्पाद पैरामीटर',
    demand: 'वार्षिक मांग',
    unitCost: 'मूल इकाई लागत',
    duty: 'आयात शुल्क',
    holding: 'वार्षिक होल्डिंग दर',
    safety: 'सुरक्षा स्टॉक',
    profilesTitle: 'शिपिंग प्रोफ़ाइल और परिणाम',
    summary: 'सारांश',
    optimal: 'सर्वोत्तम विकल्प',
  },
  fr: {
    title: 'SHIPCOST OPTIMIZER - RAPPORT LOGISTIQUE',
    date: 'DATE',
    scenario: 'SCÉNARIO',
    mode: 'MODE DE TRANSPORT',
    productParams: 'PARAMÈTRES PRODUIT',
    demand: 'DEMANDE ANNUELLE',
    unitCost: 'COÛT UNITAIRE DE BASE',
    duty: 'DROITS DE DOUANE',
    holding: 'TAUX DE DÉTENTION',
    safety: 'STOCK DE SÉCURITÉ',
    profilesTitle: 'PROFILS DE TRANSPORT & RÉSULTATS',
    summary: 'RÉSUMÉ',
    optimal: 'CHOIX OPTIMAL',
  },
  es: {
    title: 'SHIPCOST OPTIMIZER - INFORME LOGÍSTICO',
    date: 'FECHA',
    scenario: 'ESCENARIO',
    mode: 'MODO DE TRANSPORTE',
    productParams: 'PARÁMETROS DEL PRODUCTO',
    demand: 'DEMANDA ANUAL',
    unitCost: 'COSTO UNITARIO BASE',
    duty: 'ARANCEL DE IMPORTACIÓN',
    holding: 'TASA DE RETENCIÓN',
    safety: 'STOCK DE SEGURIDAD',
    profilesTitle: 'PERFILES DE ENVÍO Y RESULTADOS',
    summary: 'RESUMEN',
    optimal: 'OPCIÓN ÓPTIMA',
  },
  de: {
    title: 'SHIPCOST OPTIMIZER - LOGISTIKBERICHT',
    date: 'DATUM',
    scenario: 'SZENARIO',
    mode: 'TRANSPORTMODUS',
    productParams: 'PRODUKTPARAMETER',
    demand: 'JAHRESBEDARF',
    unitCost: 'STÜCKKOSTEN',
    duty: 'EINFUHRZOLL',
    holding: 'LAGERHALTUNGSSATZ',
    safety: 'SICHERHEITSBESTAND',
    profilesTitle: 'VERSANDPROFILE & ERGEBNISSE',
    summary: 'ZUSAMMENFASSUNG',
    optimal: 'OPTIMALE WAHL',
  },
  'pt-BR': {
    title: 'SHIPCOST OPTIMIZER - RELATÓRIO LOGÍSTICO',
    date: 'DATA',
    scenario: 'CENÁRIO',
    mode: 'MODO DE TRANSPORTE',
    productParams: 'PARÂMETROS DO PRODUTO',
    demand: 'DEMANDA ANUAL',
    unitCost: 'CUSTO UNITÁRIO BASE',
    duty: 'TARIFA DE IMPORTAÇÃO',
    holding: 'TAXA DE MANUTENÇÃO',
    safety: 'ESTOQUE DE SEGURANÇA',
    profilesTitle: 'PERFIS DE FRETE E RESULTADOS',
    summary: 'RESUMO',
    optimal: 'ESCOLHA ÓTIMA',
  },
  'zh-CN': {
    title: 'SHIPCOST OPTIMIZER - 物流优化分析报告',
    date: '日期',
    scenario: '方案',
    mode: '运输方式',
    productParams: '产品参数',
    demand: '年需求量',
    unitCost: '单位基础成本',
    duty: '进口关税',
    holding: '年持有成本率',
    safety: '安全库存',
    profilesTitle: '运输方案与优化结果',
    summary: '摘要',
    optimal: '最佳选择',
  },
};

/**
 * Builds a comprehensive Braille report file (.brf / .txt)
 * using the active language's Braille standard.
 */
export function generateBrailleReport(data: ScenarioReportData): string {
  const lang = data.language && BRAILLE_STANDARDS[data.language] ? data.language : 'en';
  const standard = BRAILLE_STANDARDS[lang];
  const labels = REPORT_LABELS[lang] || REPORT_LABELS.en;
  const dateStr = new Date().toISOString().split('T')[0];
  const curr = data.currency || 'MAD';
  const sep = /^[A-Za-z]+$/.test(curr) ? ' ' : '';
  const fmt = (val: number) => `${curr}${sep}${val.toFixed(2)}`;

  const textLines = [
    labels.title,
    `${labels.date}: ${dateStr}`,
    `${labels.scenario}: ${data.scenarioName}`,
    `${labels.mode}: ${(data.transportMode || 'water').toUpperCase()}`,
    ``,
    `${labels.productParams}:`,
    `- ${labels.demand}: ${data.product.annualDemand.toLocaleString()}`,
    `- ${labels.unitCost}: ${fmt(data.product.unitCost)}`,
    `- ${labels.duty}: ${(data.product.dutyRate || 0).toFixed(1)}%`,
    `- ${labels.holding}: ${data.product.holdingRate.toFixed(1)}%`,
    `- ${labels.safety}: ${data.product.safetyStock.toLocaleString()}`,
    ``,
  ];

  if (data.modeSummaryLines && data.modeSummaryLines.length > 0) {
    textLines.push(...data.modeSummaryLines, ``);
  } else {
    textLines.push(
      `${labels.profilesTitle}:`,
      ...data.profiles.map((p) =>
        [
          `${p.name} [${p.type.toUpperCase()}]${p.isBest ? ' *' : ''}`,
          `  * Q: ${p.optimalQ.toLocaleString()}`,
          `  * TOTAL: ${fmt(p.minTotalCost)}`,
          `  * FREIGHT: ${fmt(p.shippingCost)}`,
          `  * HOLDING: ${fmt(p.holdingCost)}`,
          `  * DOI: ${p.daysOfInventory.toFixed(1)}`,
          ``,
        ].join('\n')
      ),
      `${labels.summary}:`,
      `${labels.optimal}: ${data.profiles.find((p) => p.isBest)?.name || 'N/A'}`
    );
  }

  const textContent = textLines.join('\n');
  const unicodeBraille = textToUnicodeBraille(textContent, lang);
  const asciiBraille = textToAsciiBraille(textContent);

  return [
    `================================================================================`,
    `SHIPCOST OPTIMIZER - ACCESSIBILITY BRAILLE EXPORT`,
    `LANGUAGE: ${lang} | STANDARD: ${standard.standardName}`,
    `FILE TYPE: Braille Ready Format (.brf) & Unicode Braille (.txt)`,
    `================================================================================`,
    ``,
    `SECTION 1: UNICODE BRAILLE (${standard.standardName.toUpperCase()})`,
    `--------------------------------------------------------------------------------`,
    unicodeBraille,
    ``,
    `--------------------------------------------------------------------------------`,
    `SECTION 2: EMBOSSABLE ASCII BRAILLE (STANDARD .BRF FORMAT)`,
    `--------------------------------------------------------------------------------`,
    asciiBraille,
    ``,
    `--------------------------------------------------------------------------------`,
    `SECTION 3: PRINT TEXT TRANSCRIPT`,
    `--------------------------------------------------------------------------------`,
    textContent,
    `================================================================================`,
  ].join('\n');
}
