import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { ExtractedArtifacts, InputMode, ScamAnalysisResult, ScamVerdict } from '../src/types.ts';

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
]);

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'rb.gy',
  'cutt.ly',
  'is.gd',
  'ow.ly',
  'shorturl.at',
  'tiny.cc',
  'rebrand.ly',
]);

const SUSPICIOUS_TLDS = ['.xyz', '.top', '.click', '.icu', '.vip', '.buzz', '.tk', '.ml', '.ga', '.cf', '.gq'];

const EMAIL_PROVIDERS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'rediffmail.com',
]);

const URGENCY_KEYWORDS = [
  'digital arrest',
  'cbi',
  'ncb',
  'enforcement directorate',
  'crime branch',
  'trai',
  'cyber cell',
  'customs',
  'arrest warrant',
  'non-bailable',
  'money laundering',
  'kyc expired',
  'kyc update',
  'account blocked',
  'account suspended',
  'pan card',
  'aadhaar',
  'electricity disconnect',
  'anydesk',
  'teamviewer',
  'quicksupport',
  'rustdesk',
  'screen share',
  'stay on the call',
  'do not disconnect',
  'keep it secret',
  'confidential',
  'verification fee',
  'registration fee',
  'refundable deposit',
  'part-time job',
  'prepaid task',
  'guaranteed return',
  'otp',
];

interface CacheEntry {
  result: Omit<ScamAnalysisResult, 'id' | 'createdAt' | 'cached'>;
  expiresAt: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_SIZE = 120;
const analysisCache = new Map<string, CacheEntry>();

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export function extractDeterministicSignals(rawText: string): ExtractedArtifacts {
  const text = rawText || '';
  const urlRegex = /\b(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+|\b(?:bit\.ly|tinyurl\.com|rb\.gy|cutt\.ly|t\.co|is\.gd|shorturl\.at)\/[^\s<>"{}|\\^`[\]]+/gi;
  const rawLinks = text.match(urlRegex) ?? [];
  const links = Array.from(new Set(rawLinks.map((u) => u.replace(/[.,;!?)]+$/, ''))));

  const suspiciousLinks = links.filter((link) => {
    const lower = link.toLowerCase();
    const normalized = lower.startsWith('http') ? lower : `https://${lower}`;
    try {
      const host = new URL(normalized).hostname;
      if (SHORTENER_DOMAINS.has(host)) return true;
      if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
      if (SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld))) return true;
      if (/(sbi|hdfc|icici|axis|kotak|rbi|trai|cbi|indiapost|fedex|dhl|epfo|income.?tax)/i.test(host) && !host.endsWith('.gov.in') && !host.endsWith('.nic.in')) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  });

  const phoneRegex = /(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g;
  const phones = Array.from(new Set((text.match(phoneRegex) ?? []).map((p) => p.trim())));

  const handleRegex = /\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}(?:\.[a-zA-Z]{2,})?\b/g;
  const handles = text.match(handleRegex) ?? [];
  const upiHandles = Array.from(
    new Set(
      handles.filter((h) => {
        const domain = h.split('@')[1]?.toLowerCase() ?? '';
        return !EMAIL_PROVIDERS.has(domain) && !domain.includes('.');
      })
    )
  );

  const lowerText = text.toLowerCase();
  const urgencyTriggers = URGENCY_KEYWORDS.filter((kw) => lowerText.includes(kw));

  return {
    links,
    suspiciousLinks,
    phones,
    upiHandles,
    urgencyTriggers,
  };
}

export interface AnalyzeInput {
  mode: InputMode;
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
}

function validateAndSanitizeInput(input: AnalyzeInput): {
  mode: InputMode;
  text: string;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
} {
  const mode: InputMode = input.mode === 'image' || input.mode === 'audio' ? input.mode : 'text';
  const text = typeof input.text === 'string' ? input.text.trim().slice(0, 6000) : '';

  if (mode === 'text' && text.length < 3) {
    const err = new Error('Please paste a message, link, or call transcript (at least 3 characters).');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  let cleanImageBase64: string | undefined;
  let cleanImageMime: string | undefined;
  if (input.imageBase64) {
    const mime = (input.imageMimeType ?? '').toLowerCase().trim();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      const err = new Error('Unsupported screenshot format. Please upload a PNG, JPG, or WebP image.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const stripped = input.imageBase64.replace(/^data:[^;]+;base64,/, '');
    if (stripped.length > 8_200_000) {
      const err = new Error('Screenshot is too large. Please upload an image smaller than 6 MB.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    cleanImageBase64 = stripped;
    cleanImageMime = mime;
  }

  let cleanAudioBase64: string | undefined;
  let cleanAudioMime: string | undefined;
  if (input.audioBase64) {
    const mime = (input.audioMimeType ?? '').toLowerCase().trim().split(';')[0];
    if (!ALLOWED_AUDIO_MIMES.has(mime)) {
      const err = new Error('Unsupported audio format. Please upload MP3, WAV, OGG, M4A, or WebM audio.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const stripped = input.audioBase64.replace(/^data:[^;]+;base64,/, '');
    if (stripped.length > 8_200_000) {
      const err = new Error('Audio clip is too large. Please upload a clip smaller than 6 MB.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    cleanAudioBase64 = stripped;
    cleanAudioMime = mime;
  }

  if (mode === 'image' && !cleanImageBase64) {
    const err = new Error('Please upload a screenshot to analyze.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  if (mode === 'audio' && !cleanAudioBase64 && text.length < 3) {
    const err = new Error('Please record what the caller is saying or upload an audio clip.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  return {
    mode,
    text,
    imageBase64: cleanImageBase64,
    imageMimeType: cleanImageMime,
    audioBase64: cleanAudioBase64,
    audioMimeType: cleanAudioMime,
  };
}

function buildCacheKey(clean: ReturnType<typeof validateAndSanitizeInput>): string {
  const hash = crypto.createHash('sha256');
  hash.update(clean.mode);
  hash.update('|');
  hash.update(clean.text.toLowerCase());
  if (clean.imageBase64) {
    hash.update('|img:');
    hash.update(crypto.createHash('sha256').update(clean.imageBase64).digest('hex'));
  }
  if (clean.audioBase64) {
    hash.update('|aud:');
    hash.update(crypto.createHash('sha256').update(clean.audioBase64).digest('hex'));
  }
  return hash.digest('hex');
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      const isTransient =
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('overloaded') ||
        msg.includes('econnreset') ||
        msg.includes('timeout');
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

const SYSTEM_INSTRUCTION = `You are VerifyFirst, a calm, plain-English anti-scam triage advisor built to protect everyday people in India (especially elderly parents, students, job seekers, and first-time smartphone users) when they feel scared or rushed.

Analyze the submitted message, screenshot, or call transcript/audio across the two stages of a scam:
- Stage 1 ("The Approach"): How they reached out and who they pretend to be (e.g., Police/CBI, Bank/KYC, TRAI, Customs/Courier, Employer, Relative/AI-cloned voice).
- Stage 2 ("The Hook"): How they build false trust or panic (threats of "digital arrest", artificial 2-hour deadlines, secrecy demands, asking to stay on video/call, screen-sharing apps like AnyDesk, urgent OTP/UPI requests, or upfront fees).

Strict output rules:
1. Write for someone who may be panicking or non-technical. Keep every sentence short, clear, calm, and jargon-free in English.
2. Classify verdict accurately:
   - "DANGER": Clear impersonation, pressure/fear hook, suspicious link, upfront fee, remote access request, or scam pattern.
   - "CAUTION": Ambiguous, unsolicited offer/request, or missing verifiable official details where verification is needed.
   - "SAFE": Clearly benign personal/informational message with no impersonation, urgency trap, or credential/money ask.
3. Never tell the user to click a suspicious link or call back a number inside the suspicious message. Always advise verifying through official channels (the number on the back of their bank card, official .gov.in websites, or calling the family member on a separate known number).
4. Include 2 to 4 concrete redFlags pulled directly from what was submitted (or explain why it appears safe if SAFE).
5. Provide exactly 3 short, numbered-style immediateActions they can follow right now. Include calling 1930 (National Cybercrime Helpline) if money/OTP may already be compromised.
6. Provide a 1-sentence safeReplyScript they can say out loud or send to disengage safely.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    verdict: {
      type: Type.STRING,
      description: 'Must be exactly one of: DANGER, CAUTION, SAFE',
    },
    scamCategory: {
      type: Type.STRING,
      description: 'Short category label such as Digital Arrest / Fake Police, Bank KYC Scam, Courier / Customs Scam, Job / Task Scam, Cloned Voice Emergency, Phishing Link, or Benign Message',
    },
    scamStage: {
      type: Type.STRING,
      description: 'Must be one of: The Approach (Initial Contact), The Hook (Panic & Pressure), Both Approach & Hook, No Scam Pattern',
    },
    headline: {
      type: Type.STRING,
      description: 'Short, calm, decisive 5-10 word action headline (e.g. Hang up immediately — this is a Digital Arrest scam)',
    },
    plainSummary: {
      type: Type.STRING,
      description: 'Two short, reassuring plain-English sentences explaining why this is or is not a scam.',
    },
    impersonatedEntity: {
      type: Type.STRING,
      description: 'Who the sender pretends to be (e.g., CBI / Mumbai Police, SBI Bank Support, FedEx Customs, HR Recruiter, None detected).',
    },
    pressureTactic: {
      type: Type.STRING,
      description: 'Main psychological hook used (e.g., Threat of arrest & secrecy, Account freeze deadline, Easy money upfront fee, None detected).',
    },
    redFlags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phrase: { type: Type.STRING, description: 'Exact clue or quote from the input' },
          reason: { type: Type.STRING, description: 'Plain-English explanation of why this clue matters' },
        },
        required: ['phrase', 'reason'],
      },
    },
    immediateActions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Three clear, practical steps the user should take right now.',
    },
    safeReplyScript: {
      type: Type.STRING,
      description: 'A calm one-sentence reply or hang-up line the user can say or send.',
    },
    extractedTextSnippet: {
      type: Type.STRING,
      description: 'Short 1-line summary of the input (useful especially for screenshot or audio inputs, max 120 chars).',
    },
  },
  required: [
    'verdict',
    'scamCategory',
    'scamStage',
    'headline',
    'plainSummary',
    'impersonatedEntity',
    'pressureTactic',
    'redFlags',
    'immediateActions',
    'safeReplyScript',
    'extractedTextSnippet',
  ],
};

function normalizeVerdict(raw: string): ScamVerdict {
  const upper = (raw || '').toUpperCase().trim();
  if (upper === 'DANGER' || upper === 'CAUTION' || upper === 'SAFE') {
    return upper;
  }
  return 'CAUTION';
}

function normalizeStage(raw: string): ScamAnalysisResult['scamStage'] {
  const valid: ScamAnalysisResult['scamStage'][] = [
    'The Approach (Initial Contact)',
    'The Hook (Panic & Pressure)',
    'Both Approach & Hook',
    'No Scam Pattern',
  ];
  return valid.includes(raw as ScamAnalysisResult['scamStage'])
    ? (raw as ScamAnalysisResult['scamStage'])
    : 'Both Approach & Hook';
}

export async function analyzeScam(input: AnalyzeInput): Promise<ScamAnalysisResult> {
  const clean = validateAndSanitizeInput(input);
  const cacheKey = buildCacheKey(clean);
  const now = Date.now();

  const cached = analysisCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      ...cached.result,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      cached: true,
    };
  }

  const artifacts = extractDeterministicSignals(clean.text);
  const ai = getAiClient();

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (clean.imageBase64 && clean.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: clean.imageMimeType,
        data: clean.imageBase64,
      },
    });
  }

  if (clean.audioBase64 && clean.audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: clean.audioMimeType,
        data: clean.audioBase64,
      },
    });
  }

  const contextLines: string[] = [
    `Submission mode: ${clean.mode}`,
    clean.text ? `User-provided text / transcript:\n"""\n${clean.text}\n"""` : 'No typed text provided; inspect the attached media carefully.',
  ];

  if (
    artifacts.suspiciousLinks.length > 0 ||
    artifacts.upiHandles.length > 0 ||
    artifacts.urgencyTriggers.length > 0
  ) {
    contextLines.push(
      `Automated pre-scan signals detected: suspiciousLinks=${JSON.stringify(artifacts.suspiciousLinks)}, upiHandles=${JSON.stringify(artifacts.upiHandles)}, urgencyKeywords=${JSON.stringify(artifacts.urgencyTriggers)}`
    );
  }

  parts.push({ text: contextLines.join('\n\n') });

  const response = await callGeminiWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('The analysis service returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawJson) as {
    verdict: string;
    scamCategory: string;
    scamStage: string;
    headline: string;
    plainSummary: string;
    impersonatedEntity: string;
    pressureTactic: string;
    redFlags: Array<{ phrase: string; reason: string }>;
    immediateActions: string[];
    safeReplyScript: string;
    extractedTextSnippet: string;
  };

  const previewSource = clean.text || parsed.extractedTextSnippet || `${clean.mode.toUpperCase()} submission`;
  const previewText = previewSource.replace(/\s+/g, ' ').trim().slice(0, 140);

  const baseResult: Omit<ScamAnalysisResult, 'id' | 'createdAt' | 'cached'> = {
    verdict: normalizeVerdict(parsed.verdict),
    scamCategory: parsed.scamCategory || 'Scam Triage',
    scamStage: normalizeStage(parsed.scamStage),
    headline: parsed.headline || 'Review carefully before taking action',
    plainSummary: parsed.plainSummary || 'We reviewed this submission for impersonation and pressure tactics.',
    impersonatedEntity: parsed.impersonatedEntity || 'None detected',
    pressureTactic: parsed.pressureTactic || 'None detected',
    redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags.slice(0, 5) : [],
    immediateActions: Array.isArray(parsed.immediateActions) ? parsed.immediateActions.slice(0, 4) : [],
    safeReplyScript: parsed.safeReplyScript || 'I do not share personal details or make payments over unsolicited messages or calls.',
    artifacts,
    inputMode: clean.mode,
    previewText,
  };

  if (analysisCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = analysisCache.keys().next().value;
    if (oldestKey) analysisCache.delete(oldestKey);
  }
  analysisCache.set(cacheKey, {
    result: baseResult,
    expiresAt: now + CACHE_TTL_MS,
  });

  return {
    ...baseResult,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    cached: false,
  };
}
