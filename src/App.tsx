import { useEffect, useRef, useState } from 'react';
import { normalizeASR, normalizeForTTS, type VIEResult } from './vie';
import { runMockSolarAgent } from './mockAgent';

type Mode = 'asr' | 'tts' | 'chat';

export default function App() {
  const [mode, setMode] = useState<Mode>('asr');
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const [asrStatus, setAsrStatus] = useState('Loading...');
  const [ttsStatus, setTtsStatus] = useState('Loading...');
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const [vie, setVie] = useState<VIEResult | null>(null);
  const [edited, setEdited] = useState('');
  const [ttsInput, setTtsInput] = useState(
    'BESS-07 has 50 kWh of storage and is charging at -2.5 kW. Site PV-1024 reported Alarm 039.'
  );
  const [agentReply, setAgentReply] = useState('');

  const [metrics, setMetrics] = useState({
    asrMs: 0,
    ttsMs: 0,
    audioSec: 0,
    heapMb: 'N/A',
  });

  const asrWorker = useRef<Worker | null>(null);
  const ttsWorker = useRef<Worker | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const updateHeap = () => {
    const mem = (performance as any).memory;
    if (mem?.usedJSHeapSize) {
      setMetrics((m) => ({ ...m, heapMb: `${Math.round(mem.usedJSHeapSize / 1048576)} MB` }));
    }
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const asr = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    const tts = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
    asrWorker.current = asr;
    ttsWorker.current = tts;

    asr.onmessage = (e) => {
      const { status, progress, text, latencyMs, error } = e.data;
      if (status === 'loading') setAsrStatus(`Loading ${progress}%`);
      if (status === 'ready') { setAsrStatus('Ready'); updateHeap(); }
      if (status === 'error') setAsrStatus(`Error: ${error}`);
      if (status === 'complete') {
        const result = normalizeASR(text);
        setVie(result);
        setEdited(result.normalized);
        setMetrics((m) => ({ ...m, asrMs: latencyMs }));
        setAsrStatus('Ready');
        updateHeap();
      }
    };

    tts.onmessage = (e) => {
      const { status, progress, blob, latencyMs, error } = e.data;
      if (status === 'loading') setTtsStatus(`Loading ${progress}%`);
      if (status === 'ready') { setTtsStatus('Ready'); updateHeap(); }
      if (status === 'error') { setTtsStatus(`Error: ${error}`); setSpeaking(false); }
      if (status === 'complete') {
        setMetrics((m) => ({ ...m, ttsMs: latencyMs }));
        setTtsStatus('Ready');
        const url = URL.createObjectURL(blob);
        if (audioRef.current) audioRef.current.pause();
        const audio = new Audio(url);
        audio.onended = () => setSpeaking(false);
        audioRef.current = audio;
        audio.play();
        updateHeap();
      }
    };

    asr.postMessage({ type: 'load' });
    tts.postMessage({ type: 'load' });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      asr.terminate();
      tts.terminate();
      audioRef.current?.pause();
    };
  }, []);

  const decodeAndTranscribe = async (blob: Blob) => {
    setAsrStatus('Transcribing...');
    const arrayBuffer = await blob.arrayBuffer();
    const audioCtx = new AudioContext({ sampleRate: 16000 });
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const audio = decoded.getChannelData(0);
    const durationSec = Number(decoded.duration.toFixed(2));
    await audioCtx.close();
    setMetrics((m) => ({ ...m, audioSec: durationSec }));
    asrWorker.current?.postMessage({ type: 'transcribe', audio });
  };

  const toggleRecord = async () => {
    if (!recording) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await decodeAndTranscribe(blob);
      };
      recorderRef.current = mr;
      mr.start();
      setRecording(true);
    } else {
      recorderRef.current?.stop();
      setRecording(false);
    }
  };

  const handleWavUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await decodeAndTranscribe(file);
    e.target.value = '';
  };

  const speakText = (rawText: string) => {
    setSpeaking(true);
    setTtsStatus('Synthesizing...');
    ttsWorker.current?.postMessage({ type: 'speak', text: normalizeForTTS(rawText) });
  };

  const stopAudio = () => {
    audioRef.current?.pause();
    setSpeaking(false);
  };

  const handleAskAgent = () => {
    if (!edited.trim()) return;
    const reply = runMockSolarAgent(edited);
    setAgentReply(reply);
    speakText(reply);
  };

  const rtf = metrics.audioSec > 0 ? (metrics.asrMs / 1000 / metrics.audioSec).toFixed(2) : '0.00';

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: '#f1f5f9', fontFamily: 'system-ui, sans-serif', padding: '24px' }}>
      <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* HEADER + OFFLINE INDICATOR */}
        <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid #1e293b', paddingBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 24, color: '#fbbf24' }}>SolarVoice AI</h1>
            <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 2 }}>Offline Voice Integrity Engine for Solar Technicians</div>
          </div>
          <div style={{
            padding: '6px 14px',
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 700,
            background: !isOnline ? '#064e3b' : '#1e293b',
            color: !isOnline ? '#6ee7b7' : '#cbd5e1',
            border: `1px solid ${!isOnline ? '#10b981' : '#334155'}`,
          }}>
            {!isOnline ? '● OFFLINE MODE — ALL PROCESSING ON DEVICE' : '● ONLINE — MODELS CACHED LOCALLY'}
          </div>
        </header>

        {/* PERFORMANCE DASHBOARD */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          {[
            ['Whisper ASR (q4)', `${asrStatus} (~40 MB)`],
            ['Kokoro TTS (q8)', `${ttsStatus} (~86 MB)`],
            ['ASR Time / RTF', `${metrics.asrMs} ms (${rtf}x)`],
            ['TTS Synthesis', `${metrics.ttsMs} ms`],
            ['Audio / JS Heap', `${metrics.audioSec}s / ${metrics.heapMb}`],
          ].map(([label, value]) => (
            <div key={label} style={{ background: '#1e293b', padding: 12, borderRadius: 8, border: '1px solid #334155' }}>
              <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase' }}>{label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#fde68a', marginTop: 4 }}>{value}</div>
            </div>
          ))}
        </section>

        {/* 3-MODE NAVIGATION */}
        <nav style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {([
            ['asr', 'Mode A: ASR Playground'],
            ['tts', 'Mode B: TTS Playground'],
            ['chat', 'Mode C: Voice Conversation'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              style={{
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 14,
                background: mode === key ? '#f59e0b' : '#1e293b',
                color: mode === key ? '#0f172a' : '#cbd5e1',
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* MODE A & MODE C (ASR + VIE + AGENT) */}
        {(mode === 'asr' || mode === 'chat') && (
          <section style={{ background: '#1e293b', padding: 20, borderRadius: 12, border: '1px solid #334155', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <button
                onClick={toggleRecord}
                disabled={asrStatus !== 'Ready' && !recording}
                style={{
                  padding: '12px 20px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: 15,
                  background: recording ? '#dc2626' : '#f59e0b',
                  color: recording ? '#fff' : '#0f172a',
                  opacity: asrStatus !== 'Ready' && !recording ? 0.5 : 1,
                }}
              >
                {recording ? '■ Stop & Transcribe' : '● Push to Talk'}
              </button>

              {mode === 'asr' && (
                <label style={{ padding: '11px 16px', borderRadius: 8, background: '#334155', color: '#f1f5f9', cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
                  Upload WAV / Audio
                  <input type="file" accept="audio/*" onChange={handleWavUpload} style={{ display: 'none' }} />
                </label>
              )}
            </div>

            {vie && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ background: '#0f172a', padding: 14, borderRadius: 8, border: '1px solid #334155' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>RAW ASR TRANSCRIPT (IMMUTABLE)</div>
                  <div style={{ marginTop: 6, fontSize: 15, color: '#e2e8f0' }}>{vie.raw}</div>
                </div>

                <div style={{ background: '#0f172a', padding: 14, borderRadius: 8, border: '1px solid #d97706' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#fbbf24' }}>VIE NORMALIZED TRANSCRIPT (EDITABLE)</div>
                  <textarea
                    value={edited}
                    onChange={(e) => setEdited(e.target.value)}
                    rows={2}
                    style={{ width: '100%', marginTop: 8, padding: 10, borderRadius: 6, background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: 15, boxSizing: 'border-box' }}
                  />
                </div>

                {vie.entities.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {vie.entities.map((ent, i) => (
                      <span key={i} style={{ padding: '4px 10px', borderRadius: 6, background: '#064e3b', color: '#6ee7b7', fontSize: 13, fontWeight: 600 }}>
                        {ent} ✓
                      </span>
                    ))}
                  </div>
                )}

                {vie.flags.length > 0 && (
                  <div style={{ background: '#450a0a', border: '1px solid #b91c1c', padding: 12, borderRadius: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#fca5a5' }}>⚠ VOICE INTEGRITY SAFETY FLAGS</div>
                    <ul style={{ margin: '6px 0 0 18px', padding: 0, fontSize: 13, color: '#fecaca' }}>
                      {vie.flags.map((f, i) => <li key={i}>{f.message}</li>)}
                    </ul>
                  </div>
                )}

                {mode === 'chat' && (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <button
                      onClick={handleAskAgent}
                      disabled={ttsStatus !== 'Ready' || speaking}
                      style={{ padding: '10px 18px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 700, background: '#10b981', color: '#0f172a', opacity: ttsStatus !== 'Ready' || speaking ? 0.5 : 1 }}
                    >
                      Confirm & Ask Local Agent
                    </button>
                    {speaking && (
                      <button onClick={stopAudio} style={{ padding: '10px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', background: '#475569', color: '#fff' }}>
                        Stop Audio
                      </button>
                    )}
                  </div>
                )}

                {mode === 'chat' && agentReply && (
                  <div style={{ background: '#064e3b', border: '1px solid #10b981', padding: 14, borderRadius: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6ee7b7' }}>LOCAL MOCK AGENT RESPONSE (SPOKEN VIA KOKORO)</div>
                    <div style={{ marginTop: 6, fontSize: 15, color: '#ecfdf5' }}>{agentReply}</div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* MODE B (TTS PLAYGROUND) */}
        {mode === 'tts' && (
          <section style={{ background: '#1e293b', padding: 20, borderRadius: 12, border: '1px solid #334155', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <textarea
              value={ttsInput}
              onChange={(e) => setTtsInput(e.target.value)}
              rows={3}
              style={{ width: '100%', padding: 12, borderRadius: 8, background: '#0f172a', color: '#fff', border: '1px solid #475569', fontSize: 15, boxSizing: 'border-box' }}
            />
            <div style={{ background: '#0f172a', padding: 12, borderRadius: 8, border: '1px solid #334155', fontSize: 13, color: '#cbd5e1' }}>
              <strong style={{ color: '#fbbf24' }}>VIE Spoken Normalization: </strong>
              {normalizeForTTS(ttsInput)}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => speakText(ttsInput)}
                disabled={ttsStatus !== 'Ready' || speaking}
                style={{ padding: '12px 20px', borderRadius: 8, border: 'none', cursor: 'pointer', fontWeight: 700, background: '#10b981', color: '#0f172a', opacity: ttsStatus !== 'Ready' || speaking ? 0.5 : 1 }}
              >
                {speaking ? 'Speaking...' : 'Generate Offline Speech'}
              </button>
              {speaking && (
                <button onClick={stopAudio} style={{ padding: '12px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', background: '#475569', color: '#fff' }}>
                  Stop
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
