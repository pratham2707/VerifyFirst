import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileAudio,
  ImagePlus,
  Loader2,
  Mic,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { SCAM_PRESETS } from '../data/presets';
import type { AnalyzeRequestPayload, InputMode, ScamAnalysisResult } from '../types';

interface ScamCheckerProps {
  activeResult: ScamAnalysisResult | null;
  onResult: (result: ScamAnalysisResult) => void;
  onClearResult: () => void;
  onOpenCallGuide: () => void;
  onOpenHelplines: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageForUpload(file: File): Promise<{ base64: string; mimeType: string }> {
  // Keep small images untouched; compress larger screenshots so payloads stay fast and <3MB
  if (file.size <= 900 * 1024) {
    return {
      base64: await fileToBase64(file),
      mimeType: file.type,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode screenshot.'));
      image.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { base64: await fileToBase64(file), mimeType: file.type };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ScamChecker({
  activeResult,
  onResult,
  onClearResult,
  onOpenCallGuide,
  onOpenHelplines,
}: ScamCheckerProps) {
  const [mode, setMode] = useState<InputMode>('text');
  const [text, setText] = useState('');

  // Image state
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);

  // Audio state
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Request & output UX state
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (imagePreviewUrl) {
      return () => URL.revokeObjectURL(imagePreviewUrl);
    }
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (audioPreviewUrl) {
      return () => URL.revokeObjectURL(audioPreviewUrl);
    }
  }, [audioPreviewUrl]);

  const stopSpeech = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleToggleSpeak = (result: ScamAnalysisResult) => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      stopSpeech();
      return;
    }

    window.speechSynthesis.cancel();
    const verdictLead =
      result.verdict === 'DANGER'
        ? 'Warning. Likely scam.'
        : result.verdict === 'CAUTION'
          ? 'Caution. Please verify first.'
          : 'No scam signals found.';
    const actionsText = result.immediateActions.map((a, idx) => `Step ${idx + 1}: ${a}`).join(' ');
    const fullUtterance = `${verdictLead} ${result.headline}. ${result.plainSummary} ${actionsText}`;

    const utterance = new SpeechSynthesisUtterance(fullUtterance);
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopyScript = async (script: string) => {
    try {
      await navigator.clipboard.writeText(script);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setError('Could not copy to clipboard automatically. Please select and copy the text.');
    }
  };

  const runAnalysis = async (payload: AnalyzeRequestPayload) => {
    stopSpeech();
    setError(null);
    setIsLoading(true);
    setCopiedScript(false);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as { result?: ScamAnalysisResult; error?: string };
      if (!response.ok || !data.result) {
        throw new Error(data.error || 'Could not analyze this submission. Please try again.');
      }

      onResult(data.result);
      if (window.innerWidth < 1024 && resultSectionRef.current) {
        resultSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error while checking message.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    if (mode === 'text') {
      await runAnalysis({ mode: 'text', text });
    } else if (mode === 'image') {
      await runAnalysis({
        mode: 'image',
        text,
        imageBase64: imageBase64 ?? undefined,
        imageMimeType: imageMimeType ?? undefined,
      });
    } else {
      await runAnalysis({
        mode: 'audio',
        text,
        audioBase64: audioBase64 ?? undefined,
        audioMimeType: audioMimeType ?? undefined,
      });
    }
  };

  const handleSelectImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please choose a PNG, JPG, or WebP screenshot.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Screenshot must be smaller than 10 MB.');
      return;
    }
    try {
      const prepared = await prepareImageForUpload(file);
      setImageBase64(prepared.base64);
      setImageMimeType(prepared.mimeType);
      setImageFileName(file.name);
      setImagePreviewUrl(URL.createObjectURL(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read screenshot.');
    }
  };

  const handleSelectAudio = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('audio/')) {
      setError('Please choose an audio file (MP3, WAV, M4A, OGG, or WebM).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Audio clip must be smaller than 3 MB.');
      return;
    }
    try {
      const b64 = await fileToBase64(file);
      setAudioBase64(b64);
      setAudioMimeType(file.type);
      setAudioFileName(file.name);
      setAudioPreviewUrl(URL.createObjectURL(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read audio file.');
    }
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser. You can upload an audio clip or paste what the caller said below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const blobType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: blobType });
        const file = new File([blob], 'recorded-call.webm', { type: blobType });
        try {
          const b64 = await fileToBase64(file);
          setAudioBase64(b64);
          setAudioMimeType(blobType.split(';')[0]);
          setAudioFileName('Recorded voice clip');
          setAudioPreviewUrl(URL.createObjectURL(blob));
        } catch {
          setError('Could not process recorded audio.');
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      };

      // Optional live dictation alongside audio capture
      const SpeechCtor = getSpeechRecognitionCtor();
      if (SpeechCtor) {
        const recognition = new SpeechCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-IN';
        let finalTranscript = text ? `${text} ` : '';
        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += `${transcript} `;
            } else {
              interim += transcript;
            }
          }
          setText((finalTranscript + interim).trim());
        };
        recognition.onerror = () => {
          // Audio recording still continues cleanly
        };
        recognitionRef.current = recognition;
        try {
          recognition.start();
        } catch {
          // ignore
        }
      }

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 59) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setError('Microphone permission was denied. Allow microphone access or type/upload what the caller said.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleClear = () => {
    stopSpeech();
    setCopiedScript(false);
    setError(null);
    setText('');
    setImageBase64(null);
    setImageMimeType(null);
    setImageFileName(null);
    setImagePreviewUrl(null);
    setAudioBase64(null);
    setAudioMimeType(null);
    setAudioFileName(null);
    setAudioPreviewUrl(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (audioInputRef.current) audioInputRef.current.value = '';
    onClearResult();
  };

  const handlePresetClick = async (presetText: string) => {
    setMode('text');
    setText(presetText);
    await runAnalysis({ mode: 'text', text: presetText });
  };

  const canSubmit =
    !isLoading &&
    !isRecording &&
    ((mode === 'text' && text.trim().length >= 3) ||
      (mode === 'image' && Boolean(imageBase64)) ||
      (mode === 'audio' && (Boolean(audioBase64) || text.trim().length >= 3)));

  return (
    <div className="space-y-10">
      {/* Calm Hero Introduction */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Pause before you pay, click, or share an OTP.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Paste a suspicious message, upload a screenshot, or record a caller. VerifyFirst spots impersonation and panic traps in seconds.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCallGuide}
          className="self-start lg:self-auto inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <PhoneCall className="w-4 h-4 text-slate-700" aria-hidden="true" />
          <span>On a scary call right now?</span>
        </button>
      </div>

      {/* Main Two-Column Triage Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Input Console */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
          >
            {/* Segmented Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Choose what to check"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'text'}
                  onClick={() => {
                    setMode('text');
                    setError(null);
                  }}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'text'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paste Text
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'image'}
                  onClick={() => {
                    setMode('image');
                    setError(null);
                  }}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'image'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Screenshot
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'audio'}
                  onClick={() => {
                    setMode('audio');
                    setError(null);
                  }}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'audio'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Voice / Audio
                </button>
              </div>

              {(text || imageBase64 || audioBase64 || activeResult) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {/* Mode 1: Text */}
            {mode === 'text' && (
              <div className="space-y-2">
                <label htmlFor="scam-text-input" className="block text-sm font-medium text-slate-700">
                  SMS, WhatsApp message, email, link, or what the caller said
                </label>
                <textarea
                  id="scam-text-input"
                  rows={6}
                  maxLength={6000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Example: Your SBI account is blocked today. Update KYC immediately or click the link..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors resize-y"
                />
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Never share your real bank PIN or OTP here.</span>
                  <span className="font-mono tabular-nums">{text.length} / 6000</span>
                </div>
              </div>
            )}

            {/* Mode 2: Screenshot */}
            {mode === 'image' && (
              <div className="space-y-4">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  id="screenshot-upload"
                  onChange={(e) => handleSelectImage(e.target.files?.[0])}
                />

                {!imagePreviewUrl ? (
                  <label
                    htmlFor="screenshot-upload"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleSelectImage(e.dataTransfer.files?.[0]);
                    }}
                    className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center cursor-pointer hover:bg-slate-100/70 hover:border-slate-400 transition-colors"
                  >
                    <ImagePlus className="w-8 h-8 text-slate-500" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-slate-900">
                        Upload a WhatsApp, SMS, UPI, or fake notice screenshot
                      </p>
                      <p className="text-xs text-slate-500">
                        PNG, JPG, or WebP up to 6 MB
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                    <img
                      src={imagePreviewUrl}
                      alt="Uploaded screenshot preview"
                      className="max-h-64 w-full object-contain rounded-lg bg-white"
                    />
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-600 px-1">
                      <span className="truncate">{imageFileName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setImagePreviewUrl(null);
                          setImageBase64(null);
                          setImageMimeType(null);
                          setImageFileName(null);
                          if (imageInputRef.current) imageInputRef.current.value = '';
                          if (activeResult?.inputMode === 'image') {
                            stopSpeech();
                            onClearResult();
                          }
                        }}
                        className="font-medium text-slate-900 hover:underline whitespace-nowrap shrink-0"
                      >
                        Choose another
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="image-note" className="block text-xs font-medium text-slate-600">
                    Optional context (who sent it or what they asked)
                  </label>
                  <input
                    id="image-note"
                    type="text"
                    maxLength={500}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="e.g., Received from an unknown number claiming to be FedEx"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Mode 3: Voice / Audio */}
            {mode === 'audio' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`flex items-center justify-center gap-2.5 px-4 py-3 min-h-[48px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isRecording
                        ? 'bg-red-700 text-white hover:bg-red-800'
                        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span className="font-mono tabular-nums">
                          Stop Recording ({formatDuration(recordingSeconds)})
                        </span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" aria-hidden="true" />
                        <span>Record Caller / Speak</span>
                      </>
                    )}
                  </button>

                  <label
                    htmlFor="audio-upload"
                    className="flex items-center justify-center gap-2.5 px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileAudio className="w-4 h-4" aria-hidden="true" />
                    <span>Upload Audio Clip</span>
                    <input
                      ref={audioInputRef}
                      id="audio-upload"
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={(e) => handleSelectAudio(e.target.files?.[0])}
                    />
                  </label>
                </div>

                {audioPreviewUrl && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate font-medium text-slate-800">{audioFileName || 'Audio clip ready'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAudioPreviewUrl(null);
                          setAudioBase64(null);
                          setAudioMimeType(null);
                          setAudioFileName(null);
                          if (audioInputRef.current) audioInputRef.current.value = '';
                          if (activeResult?.inputMode === 'audio') {
                            stopSpeech();
                            onClearResult();
                          }
                        }}
                        className="font-medium text-slate-900 hover:underline whitespace-nowrap shrink-0"
                      >
                        Remove audio
                      </button>
                    </div>
                    <audio controls src={audioPreviewUrl} className="w-full h-10" />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="audio-transcript" className="block text-xs font-medium text-slate-600">
                    Spoken transcript or notes (auto-fills during recording when supported)
                  </label>
                  <textarea
                    id="audio-transcript"
                    rows={4}
                    maxLength={6000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Or summarize what the caller said: e.g., They say my son was in an accident and ask for Rs 20,000 immediately..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900 focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                Checks impersonation, urgency hooks, suspicious links, and UPI traps.
              </p>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <span>Check for Scam</span>
                )}
              </button>
            </div>
          </form>

          {/* 1-Click Real Scenario Presets */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">
              Try a real India scam scenario
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {SCAM_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handlePresetClick(preset.text)}
                  className="text-left rounded-xl border border-slate-200 bg-white px-4 py-3 min-h-[56px] hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  <div className="text-sm font-medium text-slate-900 truncate">{preset.label}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{preset.contextHint}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Verdict Panel */}
        <div ref={resultSectionRef} className="lg:col-span-5">
          {isLoading ? (
            <div
              aria-busy="true"
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <div className="space-y-2">
                <div className="h-5 w-40 rounded bg-slate-200 animate-pulse" />
                <div className="h-7 w-full rounded bg-slate-200 animate-pulse" />
                <div className="h-4 w-5/6 rounded bg-slate-100 animate-pulse" />
              </div>
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="h-4 w-32 rounded bg-slate-200 animate-pulse" />
                <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
              </div>
              <p className="text-xs text-slate-500">
                Checking sender claims, urgency language, and suspicious links...
              </p>
            </div>
          ) : activeResult ? (
            <VerdictCard
              result={activeResult}
              isSpeaking={isSpeaking}
              copiedScript={copiedScript}
              onToggleSpeak={() => handleToggleSpeak(activeResult)}
              onCopyScript={() => handleCopyScript(activeResult.safeReplyScript)}
              onOpenHelplines={onOpenHelplines}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
              <div className="space-y-2">
                <h2 className="text-lg font-semibold text-slate-900">
                  How VerifyFirst protects you
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Every scam tries to reach you first, then hook you with fear or urgency before you have time to verify.
                </p>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100">
                <div className="py-4 space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    01. Spots The Approach
                  </div>
                  <p className="text-sm text-slate-600">
                    Detects fake Police, CBI, Bank KYC, Customs, Courier, Job, or cloned family impersonation.
                  </p>
                </div>
                <div className="py-4 space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    02. Breaks The Panic Hook
                  </div>
                  <p className="text-sm text-slate-600">
                    Flags secrecy demands, arrest threats, fake deadlines, screen-sharing apps, and disguised links.
                  </p>
                </div>
                <div className="py-4 space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    03. Gives Clear Next Steps
                  </div>
                  <p className="text-sm text-slate-600">
                    Delivers plain-English actions, a read-aloud option, and a safe reply script to end contact.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface VerdictCardProps {
  result: ScamAnalysisResult;
  isSpeaking: boolean;
  copiedScript: boolean;
  onToggleSpeak: () => void;
  onCopyScript: () => void;
  onOpenHelplines: () => void;
}

function VerdictCard({
  result,
  isSpeaking,
  copiedScript,
  onToggleSpeak,
  onCopyScript,
  onOpenHelplines,
}: VerdictCardProps) {
  const verdictMeta =
    result.verdict === 'DANGER'
      ? {
          label: 'Likely Scam — Do Not Engage',
          containerClass: 'bg-red-50 border-red-200 text-red-900',
          iconClass: 'text-red-700',
          Icon: ShieldAlert,
        }
      : result.verdict === 'CAUTION'
        ? {
            label: 'Suspicious — Verify Before Acting',
            containerClass: 'bg-amber-50 border-amber-200 text-amber-950',
            iconClass: 'text-amber-700',
            Icon: AlertTriangle,
          }
        : {
            label: 'No Scam Signals Found',
            containerClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
            iconClass: 'text-emerald-700',
            Icon: ShieldCheck,
          };

  const VerdictIcon = verdictMeta.Icon;

  const hasArtifacts =
    result.artifacts.links.length > 0 ||
    result.artifacts.upiHandles.length > 0 ||
    result.artifacts.phones.length > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Top Semantic Verdict Header */}
      <div className={`border-b px-6 py-5 space-y-2.5 ${verdictMeta.containerClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <VerdictIcon className={`w-5 h-5 shrink-0 ${verdictMeta.iconClass}`} aria-hidden="true" />
            <span>{verdictMeta.label}</span>
          </div>

          <button
            type="button"
            onClick={onToggleSpeak}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white/80 hover:bg-white text-xs font-medium text-slate-900 border border-black/10 transition-colors whitespace-nowrap shrink-0"
          >
            {isSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Read Aloud</span>
              </>
            )}
          </button>
        </div>

        <div className="text-xs opacity-80 flex flex-wrap items-center gap-1.5">
          <span>{result.scamCategory}</span>
          <span aria-hidden="true">·</span>
          <span>{result.scamStage}</span>
        </div>

        <h2 className="text-xl font-bold leading-snug">{result.headline}</h2>
        <p className="text-sm leading-relaxed opacity-95">{result.plainSummary}</p>
      </div>

      {/* Structured Actionable Body */}
      <div className="p-6 space-y-6">
        {/* Step-by-Step What To Do Right Now */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">What to do right now</h3>
          <ol className="space-y-2.5">
            {result.immediateActions.map((step, index) => (
              <li key={index} className="flex items-start gap-3 text-sm text-slate-800 leading-relaxed">
                <span className="font-mono tabular-nums text-xs font-semibold text-slate-500 mt-1 shrink-0">
                  0{index + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Red Flags */}
        {result.redFlags.length > 0 && (
          <section className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {result.verdict === 'SAFE' ? 'What we checked' : 'Warning signs spotted'}
            </h3>
            <ul className="space-y-3">
              {result.redFlags.map((flag, idx) => (
                <li key={idx} className="text-sm space-y-0.5">
                  <div className="font-medium text-slate-900">“{flag.phrase}”</div>
                  <div className="text-slate-600 leading-relaxed">{flag.reason}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Two-Stage Cycle Summary */}
        <section className="border-t border-slate-100 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-slate-500">Pretending to be</div>
            <div className="font-medium text-slate-900 mt-0.5">{result.impersonatedEntity}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Pressure tactic</div>
            <div className="font-medium text-slate-900 mt-0.5">{result.pressureTactic}</div>
          </div>
        </section>

        {/* Extracted Artifacts (Rendered strictly as safe non-clickable text) */}
        {hasArtifacts && (
          <section className="border-t border-slate-100 pt-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600">
              Extracted links & handles (disabled for safety)
            </h3>
            <div className="space-y-1.5 font-mono text-xs text-slate-700 break-all">
              {result.artifacts.links.map((link) => (
                <div key={link} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                  Link: {link}
                </div>
              ))}
              {result.artifacts.upiHandles.map((upi) => (
                <div key={upi} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                  UPI: {upi}
                </div>
              ))}
              {result.artifacts.phones.map((phone) => (
                <div key={phone} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 tabular-nums">
                  Phone: {phone}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Safe Reply / Hang-Up Script */}
        <section className="border-t border-slate-100 pt-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Safe reply or hang-up line</h3>
            <button
              type="button"
              onClick={onCopyScript}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Line</span>
                </>
              )}
            </button>
          </div>
          <p className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-800 leading-relaxed">
            “{result.safeReplyScript}”
          </p>
        </section>

        {result.verdict !== 'SAFE' && (
          <div className="border-t border-slate-100 pt-4 flex items-center justify-between gap-3 text-xs text-slate-600">
            <span>Already clicked a link or sent money?</span>
            <button
              type="button"
              onClick={onOpenHelplines}
              className="font-semibold text-red-700 hover:underline whitespace-nowrap shrink-0"
            >
              See 1930 Emergency Steps
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
