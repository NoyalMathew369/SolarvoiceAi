import { KokoroTTS } from 'kokoro-js';

let tts: KokoroTTS | null = null;

self.addEventListener('message', async (event) => {
  const { type, text, voice = 'af_heart' } = event.data;

  if (type === 'load') {
    try {
      self.postMessage({ status: 'loading', progress: 0 });
      tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (p: any) => {
          if (p.status === 'progress') {
            self.postMessage({ status: 'loading', progress: Math.round(p.progress) });
          }
        },
      });
      self.postMessage({ status: 'ready' });
    } catch (err: any) {
      self.postMessage({ status: 'error', error: err?.message || String(err) });
    }
  }

  if (type === 'speak') {
    if (!tts) return;
    try {
      const start = performance.now();
      const audio = await tts.generate(text, { voice });
      const blob = audio.toBlob();
      self.postMessage({
        status: 'complete',
        blob,
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err: any) {
      self.postMessage({ status: 'error', error: err?.message || String(err) });
    }
  }
});
