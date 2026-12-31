import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrCodeViewProps {
  value: string;
  size?: number;
  label?: string;
  onDataUrlReady?: (url: string) => void;
}

export function QrCodeView({
  value,
  size = 160,
  label = 'Scannable QR code',
  onDataUrlReady,
}: QrCodeViewProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return;
    }

    QRCode.toDataURL(value, {
      width: Math.max(size * 2, 320),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0022A8',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setError(null);
          onDataUrlReady?.(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not generate QR code.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [value, size, onDataUrlReady]);

  if (error) {
    return (
      <div
        className="flex items-center justify-center p-4 rounded bg-error-container text-on-error-container text-center font-label text-label-sm"
        style={{ width: size, height: size }}
      >
        {error}
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm"
        style={{ width: size, height: size }}
      >
        Generating...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={label}
      className="block rounded-sm"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  );
}
