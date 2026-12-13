import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber: any = null;

self.addEventListener('message', async (event) => {
  const { type, audio } = event.data;

  if (type === 'load') {
    try {
      self.postMessage({ status: 'loading', progress: 0 });
      transcriber = await pipeline(
        'automatic-speech-recognition',
        'onnx-community/whisper-base.en',
        {
          dtype: 'q4',
          device: 'wasm',
          progress_callback: (p: any) => {
            if (p.status === 'progress') {
              self.postMessage({ status: 'loading', progress: Math.round(p.progress) });
            }
          },
        }
      );
      self.postMessage({ status: 'ready' });
    } catch (err: any) {
      self.postMessage({ status: 'error', error: err?.message || String(err) });
    }
  }

  if (type === 'transcribe') {
    if (!transcriber) return;
    try {
      const start = performance.now();
      const output = await transcriber(audio);
      self.postMessage({
        status: 'complete',
        text: output.text?.trim() || '',
        latencyMs: Math.round(performance.now() - start),
      });
    } catch (err: any) {
      self.postMessage({ status: 'error', error: err?.message || String(err) });
    }
  }
});
