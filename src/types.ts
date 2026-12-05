export type ScamVerdict = 'DANGER' | 'CAUTION' | 'SAFE';

export type InputMode = 'text' | 'image' | 'audio';

export interface RedFlag {
  phrase: string;
  reason: string;
}

export interface ExtractedArtifacts {
  links: string[];
  suspiciousLinks: string[];
  phones: string[];
  upiHandles: string[];
  urgencyTriggers: string[];
}

export interface ScamAnalysisResult {
  id: string;
  verdict: ScamVerdict;
  scamCategory: string;
  scamStage: 'The Approach (Initial Contact)' | 'The Hook (Panic & Pressure)' | 'Both Approach & Hook' | 'No Scam Pattern';
  headline: string;
  plainSummary: string;
  impersonatedEntity: string;
  pressureTactic: string;
  redFlags: RedFlag[];
  immediateActions: string[];
  safeReplyScript: string;
  artifacts: ExtractedArtifacts;
  inputMode: InputMode;
  previewText: string;
  createdAt: string;
  cached?: boolean;
}

export interface AnalyzeRequestPayload {
  mode: InputMode;
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
}
