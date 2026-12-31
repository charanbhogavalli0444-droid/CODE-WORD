import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { Camera, CameraOff, ScanLine } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createAsyncCancellationGuard, stopCameraResources } from '../lib/mediaLifecycle';

interface QrScannerPanelProps {
  onDecoded: (rawText: string) => void;
  onClose: () => void;
}

export function QrScannerPanel({ onDecoded, onClose }: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const handledRef = useRef(false);
  const guardRef = useRef(createAsyncCancellationGuard());

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const releaseMedia = useCallback(() => {
    const videoEl = videoRef.current;
    const stream = (videoEl?.srcObject as MediaStream | null) ?? null;
    stopCameraResources(controlsRef.current, stream);
    controlsRef.current = null;
    if (videoEl) {
      videoEl.srcObject = null;
    }
  }, []);

  const stopScanner = useCallback(() => {
    guardRef.current.cancel();
    releaseMedia();
    if (!guardRef.current.isDisposed()) {
      setActive(false);
      setStarting(false);
    }
  }, [releaseMedia]);

  const startScanner = useCallback(
    async (deviceId?: string) => {
      const runId = guardRef.current.begin();
      releaseMedia();
      handledRef.current = false;

      if (!guardRef.current.isCurrent(runId)) return;
      setError(null);
      setActive(false);
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        if (guardRef.current.isCurrent(runId)) {
          setError('Camera access is not supported in this browser. Enter the CODEWORD manually.');
          setStarting(false);
        }
        return;
      }

      try {
        const reader = new BrowserQRCodeReader();
        const available = await BrowserQRCodeReader.listVideoInputDevices();
        if (!guardRef.current.isCurrent(runId)) {
          return;
        }
        setDevices(available);
        const targetId = deviceId || selectedDeviceId || available[0]?.deviceId || undefined;
        if (targetId && !selectedDeviceId) {
          setSelectedDeviceId(targetId);
        }

        const videoEl = videoRef.current;
        if (!videoEl || !guardRef.current.isCurrent(runId)) {
          if (guardRef.current.isCurrent(runId)) {
            setStarting(false);
          }
          return;
        }

        const controls = await reader.decodeFromVideoDevice(
          targetId,
          videoEl,
          (result, _err, scannerControls) => {
            if (!guardRef.current.isCurrent(runId)) {
              stopCameraResources(scannerControls, (videoEl.srcObject as MediaStream | null) ?? null);
              return;
            }
            controlsRef.current = scannerControls;
            if (result && !handledRef.current) {
              handledRef.current = true;
              const text = result.getText();
              guardRef.current.cancel();
              releaseMedia();
              setActive(false);
              onDecoded(text);
            }
          },
        );

        if (!guardRef.current.isCurrent(runId)) {
          stopCameraResources(controls, (videoEl.srcObject as MediaStream | null) ?? null);
          if (videoEl.srcObject) {
            videoEl.srcObject = null;
          }
          return;
        }

        controlsRef.current = controls;
        setActive(true);
        setStarting(false);
      } catch (err) {
        releaseMedia();
        if (!guardRef.current.isCurrent(runId)) return;
        setActive(false);
        setStarting(false);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError('Camera permission was denied. Allow camera access or enter the CODEWORD manually.');
        } else if (name === 'NotFoundError') {
          setError('No camera device was found. Please type the patient CODEWORD manually.');
        } else {
          setError('Could not start camera QR scanner. Ensure HTTPS is active or enter the code manually.');
        }
      }
    },
    [onDecoded, releaseMedia, selectedDeviceId],
  );

  useEffect(() => {
    guardRef.current = createAsyncCancellationGuard();
    void startScanner();
    return () => {
      guardRef.current.dispose();
      releaseMedia();
    };
    // Intentionally start once on mount; device selection explicitly restarts the scanner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = () => {
    stopScanner();
    onClose();
  };

  return (
    <div className="p-gutter-lg rounded-md bg-cobalt text-on-cobalt flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <ScanLine className="w-7 h-7 text-tangerine shrink-0" />
          <div className="flex flex-col">
            <span className="font-title text-title-md">
              {starting
                ? 'Starting camera...'
                : active
                  ? 'Camera ready for patient QR'
                  : 'QR camera scanner'}
            </span>
            <span className="font-body text-body-md text-on-cobalt/80">
              Hold the patient&apos;s QR code inside the frame. No health details appear until consent.
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="px-3.5 py-2 rounded border border-on-cobalt/35 font-label text-label-sm whitespace-nowrap shrink-0 hover:bg-on-cobalt/10"
        >
          Close
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-md"
        >
          {error}
        </div>
      )}

      <div className="relative w-full aspect-video rounded bg-cobalt-deep overflow-hidden flex items-center justify-center border border-on-cobalt/20">
        <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
        {active && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-44 h-44 border-2 border-tangerine rounded-md" />
          </div>
        )}
        {!active && !starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-on-cobalt/80 p-4 text-center">
            <CameraOff className="w-8 h-8" />
            <span className="font-label text-label-sm">Camera inactive</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {devices.length > 1 && (
          <select
            aria-label="Select camera"
            value={selectedDeviceId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedDeviceId(id);
              void startScanner(id);
            }}
            className="px-3 py-2 rounded bg-cobalt-deep text-on-cobalt border border-on-cobalt/30 font-label text-label-sm"
          >
            {devices.map((d, idx) => (
              <option key={d.deviceId || idx} value={d.deviceId}>
                {d.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-2 ml-auto">
          {active ? (
            <button
              type="button"
              onClick={stopScanner}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-on-cobalt text-cobalt font-label text-label-sm hover:bg-light-primary-container"
            >
              <CameraOff className="w-4 h-4" />
              Stop scanner
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startScanner(selectedDeviceId || undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-on-cobalt text-cobalt font-label text-label-sm hover:bg-light-primary-container"
            >
              <Camera className="w-4 h-4" />
              Start scanner
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
