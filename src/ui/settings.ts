import { useEffect, useState } from 'react';
import type { Difficulty, GameState, RuleSet } from '../engine/engine';

export interface SeatSetup {
  kind: 'human' | 'ai';
  name: string;
  difficulty: Difficulty;
}

export interface GameOptions {
  rules: RuleSet;
  openHoldings: boolean;
  animations: boolean;
  aiSpeed: 'fast' | 'normal' | 'slow';
  view: '3d' | '2d';
}

export interface SavedSetup {
  seats: SeatSetup[];
  options: GameOptions;
}

export const DEFAULT_OPTIONS: GameOptions = {
  rules: 'classic',
  openHoldings: true,
  animations: true,
  aiSpeed: 'normal',
  view: '3d',
};

export const AI_NAMES = ['알파', '베타', '감마', '델타', '엡실론', '제타'];
export const DIFF_LABEL: Record<Difficulty, string> = { easy: '쉬움', normal: '보통', hard: '어려움' };
export const AI_DELAY = { fast: 350, normal: 900, slow: 1500 };

// 브라우저 저장소는 막혀 있을 수 있으니 항상 try/catch
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 실패는 무시 */
  }
}

export const KEYS = { nick: 'esq.nick', setup: 'esq.setup', game: 'esq.game' };

export interface SavedGame {
  state: GameState;
  options: GameOptions;
}

export type Device = 'mobile' | 'tablet' | 'pc';

export function useDevice(): Device {
  const get = (): Device => {
    const w = window.innerWidth;
    if (w >= 1024) return 'pc';
    if (w >= 768) return 'tablet';
    return 'mobile';
  };
  const [d, setD] = useState<Device>(get);
  useEffect(() => {
    const on = () => setD(get());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return d;
}

let webgl: boolean | null = null;
/** WebGL 지원 여부 (한 번만 검사하고, 검사용 컨텍스트는 바로 해제) */
export function hasWebGL(): boolean {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

export function usePortrait(): boolean {
  const [p, setP] = useState(() => window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => setP(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return p;
}
