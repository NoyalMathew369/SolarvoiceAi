export interface SafetyFlag {
  type: 'negation' | 'ambiguity' | 'negative_value';
  token: string;
  message: string;
}

export interface VIEResult {
  raw: string;
  normalized: string;
  flags: SafetyFlag[];
  entities: string[];
}

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', oh: '0', one: '1', two: '2', three: '3',
  four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

const DIGIT_TO_WORD: Record<string, string> = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
  '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine',
};

function spokenDigitsToString(phrase: string): string {
  return phrase
    .trim()
    .split(/\s+/)
    .map((w) => DIGIT_WORDS[w.toLowerCase()] ?? w)
    .join('');
}

export function normalizeASR(raw: string): VIEResult {
  let text = raw.trim();
  const flags: SafetyFlag[] = [];
  const entities: string[] = [];

  // 1. Equipment IDs & Alarms (preserves leading zeros)
  text = text.replace(
    /\b(?:p\s*v|pv)\s+((?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)\s*){2,5})\b/gi,
    (_, d) => {
      const id = `PV-${spokenDigitsToString(d)}`;
      entities.push(id);
      return id;
    }
  );

  text = text.replace(
    /\b(?:b\s*e\s*s\s*s|bess|best)\s+((?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)\s*){1,4})\b/gi,
    (_, d) => {
      const id = `BESS-${spokenDigitsToString(d)}`;
      entities.push(id);
      return id;
    }
  );

  text = text.replace(
    /\balarm\s+((?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)\s*){2,4})\b/gi,
    (_, d) => {
      const id = `Alarm ${spokenDigitsToString(d)}`;
      entities.push(id);
      return id;
    }
  );

  text = text.replace(
    /\b(?:m\s*p\s*p\s*t|mppt|empty\s*tea)\s+(one|two|three|four|\d)\b/gi,
    (_, d) => {
      const id = `MPPT ${DIGIT_WORDS[d.toLowerCase()] ?? d}`;
      entities.push(id);
      return id;
    }
  );

  // 2. Negative values & spoken decimals
  text = text.replace(/\bminus\s+(\d+(?:\.\d+)?)\b/gi, '-$1');

  // 3. Electrical units & acronyms (kWh before kW, MWp before MW)
  text = text
    .replace(/\bkilowatt[\s-]*hours?\b/gi, 'kWh')
    .replace(/\bkilowatts?\b/gi, 'kW')
    .replace(/\bmegawatt[\s-]*peak\b/gi, 'MWp')
    .replace(/\bmegawatts?\b/gi, 'MW')
    .replace(/\bstate of charge\b/gi, 'SOC')
    .replace(/\bvolts?\s+d\s*c\b/gi, 'V DC')
    .replace(/\bvolts?\s+a\s*c\b/gi, 'V AC');

  // 4. Safety & Ambiguity Flags (never silently mutate—flag for technician confirmation)
  (text.match(/\b(do not|don't|never|until|unless|not confirmed)\b/gi) || []).forEach((token) =>
    flags.push({ type: 'negation', token, message: `Safety-critical phrasing: "${token}"` })
  );

  (text.match(/-\d+(?:\.\d+)?/g) || []).forEach((token) =>
    flags.push({ type: 'negative_value', token, message: `Verify negative polarity: ${token}` })
  );

  (text.match(/\b(13|30|14|40|15|50|16|60|17|70|18|80|19|90)%?\b/g) || []).forEach((token) =>
    flags.push({ type: 'ambiguity', token, message: `Confirm phonetically similar number: ${token}` })
  );

  return { raw, normalized: text, flags, entities };
}

export function normalizeForTTS(input: string): string {
  return input
    .replace(/\bPV-(\d+)\b/g, (_, d: string) => `P V, ${d.split('').map((x) => DIGIT_TO_WORD[x]).join(' ')}`)
    .replace(/\bBESS-(\d+)\b/g, (_, d: string) => `B E S S, ${d.split('').map((x) => DIGIT_TO_WORD[x]).join(' ')}`)
    .replace(/\bAlarm\s+(\d+)\b/gi, (_, d: string) => `Alarm ${d.split('').map((x) => DIGIT_TO_WORD[x]).join(' ')}`)
    .replace(/\bMPPT\s*(\d+)\b/gi, 'M P P T $1')
    .replace(/(^|\s)-(\d+(?:\.\d+)?)/g, '$1minus $2')
    .replace(/\bkWh\b/g, 'kilowatt-hours')
    .replace(/\bkW\b/g, 'kilowatts')
    .replace(/\bMWp\b/g, 'megawatt peak')
    .replace(/\bMW\b/g, 'megawatts')
    .replace(/\bSOC\b/g, 'state of charge')
    .replace(/\bV\s*DC\b/g, 'volts D C')
    .replace(/\bV\s*AC\b/g, 'volts A C');
}
