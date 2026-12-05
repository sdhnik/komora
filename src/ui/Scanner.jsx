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

const CAM_KEY = 'komora.cameraId';
const BACK = /back|rear|environment|задн|тильн/i;

/** Задні камери. На Samsung та інших «facingMode: environment» часто дає ширококутну без автофокуса. */
async function backCameras() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const back = all.filter((d) => BACK.test(d.label));
  return back.length ? back : all;
}

/** Основна задня камера: збережений вибір, інакше «camera2 0» (так Android називає основну), інакше перша задня. */
function preferred(cams) {
  const saved = localStorage.getItem(CAM_KEY);
  return cams.find((c) => c.deviceId === saved)
    ?? cams.find((c) => /camera2? 0\b/.test(c.label))
    ?? cams[0];
}

/** Штрихкод з фото (рідна камера телефона фокусується краще). */
export async function detectInFile(file) {
  const detector = new window.BarcodeDetector({ formats: FORMATS });
  const bmp = await createImageBitmap(file);
  try {
    const found = await detector.detect(bmp);
    return found.find((b) => /^\d{8,14}$/.test(b.rawValue))?.rawValue ?? null;
  } finally { bmp.close?.(); }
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
  const [cams, setCams] = useState([]);
  const [camId, setCamId] = useState(null); // null — ще не вибрано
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
    const open = (video) => navigator.mediaDevices.getUserMedia({ video, audio: false });
    const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    (async () => {
      try {
        if (camId) {
          stream = await open({ deviceId: { exact: camId }, ...size });
        } else {
          stream = await open({ facingMode: 'environment', ...size });
          // Після дозволу видно назви камер: перемикаємось на основну, якщо дали іншу.
          const list = await backCameras().catch(() => []);
          if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
          setCams(list);
          const want = preferred(list);
          const got = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
          if (want && want.deviceId && want.deviceId !== got) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
            setCamId(want.deviceId); // ефект перезапуститься з потрібною камерою
            return;
          }
          if (got) setCamId(got);
          return;
        }
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        if (!cams.length) setCams(await backCameras().catch(() => []));
        track.current = stream.getVideoTracks()[0];
        const caps = track.current?.getCapabilities?.() ?? {};
        setTorch(caps.torch ? false : null);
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
        if (camId && e?.name === 'OverconstrainedError') { localStorage.removeItem(CAM_KEY); setCamId(null); return; }
        setError(e?.name === 'NotAllowedError' ? 'denied' : 'camera');
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camId]);

  const nextCam = () => {
    if (cams.length < 2) return;
    const i = cams.findIndex((c) => c.deviceId === camId);
    const next = cams[(i + 1) % cams.length].deviceId;
    localStorage.setItem(CAM_KEY, next);
    setCamId(next);
  };
  const camNo = cams.findIndex((c) => c.deviceId === camId) + 1;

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
      {cams.length > 1 && !error && (
        <button onClickCapture={(e) => e.stopPropagation()} class="scan-cam" onClick={nextCam} aria-label="Інша камера">
          Камера {camNo || 1} з {cams.length}
        </button>
      )}
    </div>
  );
}
