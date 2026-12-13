# Mobile Architecture & Integration Path

SolarVoice AI is designed around a **UI + Pure Core + Runtime Adapter** separation so the exact same domain intelligence runs identically on Web and mobile (Android / iOS).

---

## 1. Portable Core Layer (100% Shared Code)

The following TypeScript modules have **zero DOM or browser dependencies** and drop directly into React Native (Hermes) or Expo Development Builds without modification:

* `src/vie.ts` — Voice Integrity Engine (ASR Inverse Text Normalization, Safety Flags, TTS Text Normalization).
* `src/mockAgent.ts` — Local deterministic solar diagnostics agent.
* `src/core/interfaces.ts` — Shared `ASREngine` and `TTSEngine` contracts.

---

## 2. Runtime Adapter Mapping (Web vs. Mobile)

Only the inference and audio I/O adapters swap per platform behind the shared engine contracts:

| Capability | Web Implementation (Current) | React Native / Expo Mobile Equivalent |
| :--- | :--- | :--- |
| **ASR Runtime** | `@huggingface/transformers` (`whisper-base.en` q4 WASM) | `whisper.rn` (native C++ `whisper.cpp` bindings via JSI, `ggml-base.en-q5_1.bin`) |
| **TTS Runtime** | `kokoro-js` (`Kokoro-82M` q8 ONNX WASM) | `onnxruntime-react-native` running the exact same `Kokoro-82M-v1.0-ONNX` (`q8`) model |
| **Audio Capture** | Web `MediaRecorder` + `AudioContext` (16 kHz mono) | `react-native-audio-recorder-player` or `expo-av` recording 16 kHz PCM WAV |
| **Audio Playback** | HTML5 `Audio` | `expo-av` (`Audio.Sound`) |
| **Offline Storage** | Browser Cache Storage | `expo-file-system` (`FileSystem.documentDirectory`) with first-launch model download & SHA-256 verification |
| **Background Execution** | Web Workers (`whisper.worker.ts`, `kokoro.worker.ts`) | Native C++ worker threads (JSI / ONNX Runtime thread pool) — keeps JS/UI thread at 60 FPS |

---

## 3. Mobile Memory & Hardware Considerations

* **Download Budget:** ~126 MB combined (`~40–60 MB` quantized Whisper + `~86 MB` Kokoro `q8`), well below the 150 MB preferred limit.
* **Peak RAM:** Native `whisper.cpp` + ONNX Runtime Mobile uses ~250–350 MB peak RAM (significantly lower than browser WASM overhead), staying safely under the 500 MB target on mid-range Android devices.
* **Hardware Acceleration:** ONNX Runtime Mobile automatically delegates to **NNAPI** (Android) and **CoreML** (iOS) where available, cutting Real-Time Factor (RTF) below `0.3x`.
