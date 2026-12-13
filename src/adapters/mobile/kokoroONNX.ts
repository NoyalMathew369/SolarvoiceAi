import type { TTSEngine } from '../../core/interfaces';

/**
 * React Native / Expo Development Build TTS Adapter
 * Native dependencies: onnxruntime-react-native + expo-av
 */
export class KokoroMobileAdapter implements TTSEngine {
  private session: any = null;
  private modelPath: string;

  constructor(modelPath = 'file:///models/kokoro-82m-q8.onnx') {
    this.modelPath = modelPath;
  }

  async load(): Promise<void> {
    // const ort = await import('onnxruntime-react-native');
    // this.session = await ort.InferenceSession.create(this.modelPath, {
    //   executionProviders: ['nnapi', 'coreml', 'cpu'],
    // });
    this.session = { ready: true, modelPath: this.modelPath };
  }

  async speak(normalizedText: string): Promise<{ latencyMs: number }> {
    if (!this.session) throw new Error('Kokoro ONNX mobile session not initialized');
    const start = Date.now();
    // 1. Phonemize normalizedText -> token IDs
    // 2. Run this.session.run({ tokens }) -> PCM Float32Array
    // 3. Play PCM buffer via expo-av Audio.Sound
    void normalizedText;
    return { latencyMs: Date.now() - start };
  }

  async stop(): Promise<void> {
    // Stop active expo-av Audio.Sound instance
  }
}
