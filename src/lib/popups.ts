// Popups de resultado: um card de vidro que desce do topo e some sozinho.
export type PopupTone = "win" | "tie" | "gale" | "loss" | "lock" | "maintenance";

export interface Popup {
  id: number;
  emoji: string;
  title: string;
  description: string;
  tone: PopupTone;
}

let current: Popup | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const prefs = { sound: true, vibration: true };
let audio: AudioContext | null = null;

export function setFeedbackPrefs(next: { sound: boolean; vibration: boolean }): void {
  prefs.sound = next.sound;
  prefs.vibration = next.vibration;
}

const TONES: Record<PopupTone, number[]> = {
  win: [660, 880],
  tie: [740, 988],
  gale: [520, 520],
  loss: [330, 247],
  lock: [220],
  maintenance: [392],
};

function beep(tone: PopupTone): void {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    TONES[tone].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.13;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // sem áudio neste aparelho: o popup aparece do mesmo jeito
  }
}

export function showPopup(p: Omit<Popup, "id">): void {
  current = { ...p, id: ++seq };
  listeners.forEach((l) => l());
  if (prefs.sound) beep(p.tone);
  if (prefs.vibration && typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(45);
    } catch {
      // vibração bloqueada pelo navegador
    }
  }
}

export function dismissPopup(id: number): void {
  if (current?.id !== id) return;
  current = null;
  listeners.forEach((l) => l());
}

export function subscribePopups(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const getPopup = (): Popup | null => current;
