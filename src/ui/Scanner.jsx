import { useEffect, useRef, useState } from 'preact/hooks';
import { Ico } from './components.jsx';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
export const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

/**
 * Фокус і наближення. Основна камера телефона часто не фокусується зблизька, тож трохи наближаємо
 * (тримати телефон далі — і фокус ловиться) і просимо безперервний автофокус.
 */
async function tune(track, caps, again = false) {
  if (!track?.applyConstraints) return;
  const adv = {};
  if (caps.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
  if (caps.zoom && caps.zoom.max >= 1.5) adv.zoom = Math.min(caps.zoom.max, 2);
  try {
    if (again && caps.focusMode?.includes('single-shot')) await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
    if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] });
  } catch { /* камера не підтримує — працюємо як є */ }
}

/**
 * Камера + BarcodeDetector (Chrome на Android). Знайдений код віддає в onCode;
 * той самий код не повторюється 2,5 с. Поки paused — камера працює, але коди не читаються.
 */
export function Scanner({ onCode, paused }) {
  const video = useRef(null);
  const track = useRef(null);
  const [error, setError] = useState(canScan() ? null : 'unsupported');
  const [torch, setTorch] = useState(null); // null — ліхтарика немає
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    if (!canScan()) return undefined;
    let stop = false;
    let stream = null;
    let timer = null;
    let last = { code: null, at: 0 };
    const detector = new window.BarcodeDetector({ formats: FORMATS });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] },
          audio: false,
        });
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        track.current = stream.getVideoTracks()[0];
        const caps = track.current?.getCapabilities?.() ?? {};
        if (caps.torch) setTorch(false);
        await tune(track.current, caps);
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        const tick = async () => {
          if (stop) return;
          if (!pausedRef.current && video.current?.readyState >= 2) {
            try {
              const found = await detector.detect(video.current);
              const code = found.find((b) => /^\d{8,14}$/.test(b.rawValue))?.rawValue;
              const now = Date.now();
              if (code && !(code === last.code && now - last.at < 2500)) {
                last = { code, at: now };
                if (navigator.vibrate) navigator.vibrate(30);
                cb.current(code);
              }
            } catch { /* кадр не прочитався */ }
          }
          timer = setTimeout(tick, 200);
        };
        tick();
      } catch (e) {
        setError(e?.name === 'NotAllowedError' ? 'denied' : 'camera');
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Дотик до кадру — сфокусуватися ще раз.
  const refocus = () => tune(track.current, track.current?.getCapabilities?.() ?? {}, true);

  const toggleTorch = async () => {
    try {
      await track.current.applyConstraints({ advanced: [{ torch: !torch }] });
      setTorch(!torch);
    } catch { setTorch(null); }
  };

  return (
    <div class="scanner" onClick={refocus}>
      {!error && <video ref={video} muted playsInline aria-hidden="true" />}
      <div class="scan-frame" aria-hidden="true"><i /><i /><i /><i /><b /></div>
      {error && (
        <p class="scan-error">
          {error === 'unsupported' ? 'Цей браузер не вміє читати штрихкоди камерою. Відкрийте Комору в Chrome на Android або введіть цифри.'
            : error === 'denied' ? 'Немає доступу до камери. Дозвольте його в налаштуваннях сайту або введіть цифри.'
              : 'Камера не запустилась. Введіть цифри штрихкоду.'}
        </p>
      )}
      {torch !== null && (
        <button onClickCapture={(e) => e.stopPropagation()} class={`round scan-torch ${torch ? 'on' : ''}`} aria-label="Ліхтарик" aria-pressed={torch} onClick={toggleTorch}>
          <Ico name="torch" size={20} color={torch ? '#141414' : '#fff'} width={1.9} />
        </button>
      )}
    </div>
  );
}
