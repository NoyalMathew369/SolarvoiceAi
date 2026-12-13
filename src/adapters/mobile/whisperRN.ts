import type { ASREngine, ASRResult } from '../../core/interfaces';

/**
 * React Native / Expo Development Build ASR Adapter
 * Native dependency: whisper.rn (JSI bindings for whisper.cpp)
 */
export class WhisperMobileAdapter implements ASREngine {
  private context: any = null;
  private modelPath: string;

  constructor(modelPath = 'file:///models/ggml-base.en-q5_1.bin') {
    this.modelPath = modelPath;
  }

  async load(): Promise<void> {
    // Dynamically imported on React Native (Hermes) runtime
    // const { initWhisper } = await import('whisper.rn');
    // this.context = await initWhisper({ filePath: this.modelPath });
    this.context = { ready: true, modelPath: this.modelPath };
  }

  async transcribe(wavFilePath: string): Promise<ASRResult> {
    if (!this.context) throw new Error('Whisper mobile context not initialized');
    const start = Date.now();
    // const { promise } = this.context.transcribe(wavFilePath, { language: 'en', beamSize: 5 });
    // const { result } = await promise;
    return {
      text: `[Native whisper.rn transcription for ${wavFilePath}]`,
      latencyMs: Date.now() - start,
    };
  }

  async dispose(): Promise<void> {
    if (this.context?.release) await this.context.release();
    this.context = null;
  }
}
