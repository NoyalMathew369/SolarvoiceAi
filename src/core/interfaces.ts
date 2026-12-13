export interface ASRResult {
  text: string;
  latencyMs: number;
}

export interface ASREngine {
  load(onProgress?: (pct: number) => void): Promise<void>;
  transcribe(audio16kHz: Float32Array | string): Promise<ASRResult>;
  dispose(): Promise<void>;
}

export interface TTSEngine {
  load(onProgress?: (pct: number) => void): Promise<void>;
  speak(normalizedText: string, voice?: string): Promise<{ latencyMs: number }>;
  stop(): Promise<void>;
}
