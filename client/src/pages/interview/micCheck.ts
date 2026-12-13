/** Browser speech support helpers shared by the setup check and the live screen. */
type RecognitionCtor = new () => SpeechRecognitionLike;
export interface SpeechRecognitionLike {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onstart: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
export interface SpeechRecognitionEventLike { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }

export function getRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
export const speechSupported = () => getRecognition() !== null && !!navigator.mediaDevices?.getUserMedia;
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Known female system voices (Windows, macOS, Chrome, Android). The interviewer, Aria, is always a woman. */
const FEMALE_RE = /\b(female|woman|heera|neerja|kalpana|veena|lekha|aditi|raveena|swara|zira|aria|jenny|michelle|emma|ava|sonia|libby|natasha|clara|samantha|karen|moira|tessa|serena|fiona|victoria|susan|hazel|catherine|allison|joanna|kendra|salli)\b/i;
const MALE_RE = /\b(male|man|ravi|prabhat|hemant|rishi|david|mark|guy|george|ryan|daniel|alex|fred|tom|james|thomas|william|brian|aaron|arthur)\b/i;

/** Pick a female English voice, Indian English first. Falls back to any English voice that is not known to be male. */
export function pickFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const female = (v: SpeechSynthesisVoice) => FEMALE_RE.test(v.name) && !/\bmale\b/i.test(v.name.replace(/female/gi, ''));
  const notMale = (v: SpeechSynthesisVoice) => !MALE_RE.test(v.name.replace(/female/gi, ''));
  const india = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-') === 'en-in';
  return en.find((v) => india(v) && female(v)) ?? en.find(female) ?? en.find((v) => india(v) && notMale(v)) ?? en.find(notMale);
}

/** Aria's talking speed: 0.25 faster than before (was 0.98). */
export const SPEECH_RATE = 1.23;

export function speak(text: string, onEnd: () => void): () => void {
  if (!ttsSupported()) { onEnd(); return () => undefined; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-IN'; u.rate = SPEECH_RATE;
  const voice = pickFemaleVoice(window.speechSynthesis.getVoices());
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.pitch = 1.15; // no female voice installed: lift the pitch a little
  let done = false;
  const end = () => { if (!done) { done = true; onEnd(); } };
  u.onend = end; u.onerror = end;
  // Some browsers never fire onend; this safety net keeps the timer logic moving.
  const guard = window.setTimeout(end, Math.max(4000, (text.length * 90) / SPEECH_RATE + 1500));
  window.speechSynthesis.speak(u);
  return () => { done = true; window.clearTimeout(guard); window.speechSynthesis.cancel(); };
}
export const stopSpeaking = () => { if (ttsSupported()) window.speechSynthesis.cancel(); };
// Chrome loads its voice list late; asking once early means the female voice is ready for the first question.
if (ttsSupported()) { window.speechSynthesis.getVoices(); window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices()); }

/** Live microphone level (0..1) for the level indicator. Returns a stop function. */
export async function watchMicLevel(onLevel: (n: number) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 256; src.connect(an);
  const data = new Uint8Array(an.frequencyBinCount); let raf = 0;
  const tick = () => { an.getByteTimeDomainData(data); let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128)); onLevel(Math.min(1, peak / 64)); raf = requestAnimationFrame(tick); };
  tick();
  return () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); onLevel(0); };
}
