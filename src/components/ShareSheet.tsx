import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Share2, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function ShareSheet({ open, onClose, onNotify }: ShareSheetProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://ccs-mono.onrender.com';

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    let active = true;
    void QRCode.toDataURL(shareUrl, {
      width: 440,
      margin: 2,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify?.('リンクをコピーしました');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('コピーに失敗しました');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'NEXGU（ネグ）',
          text: '名古屋学院大学 CCS クライアント NEXGU（ネグ）',
          url: shareUrl,
        });
      } catch {
        // User cancelled share dialog
      }
    } else {
      await handleCopy();
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QrCode size={18} />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>ネグを共有</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
          スマホのカメラで下のQRコードを読み取るか、リンクをコピーして <strong>NEXGU（ネグ）</strong> を共有できます。
        </p>

        {/* QR Code Card (always high-contrast white quiet zone for reliable camera scanning) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            padding: '20px 16px',
            borderRadius: 20,
            background: '#ffffff',
            border: '1px solid var(--border-strong)',
          }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="NEXGU（ネグ）共有用QRコード"
              style={{
                width: 210,
                height: 210,
                display: 'block',
                borderRadius: 8,
              }}
            />
          ) : (
            <div style={{ width: 210, height: 210, display: 'grid', placeItems: 'center', color: '#71717a', fontSize: 12 }}>
              QR生成中...
            </div>
          )}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#09090b', letterSpacing: '-0.02em' }}>
              NEXGU（ネグ）
            </div>
            <div className="mono" style={{ fontSize: 11.5, color: '#52525b', marginTop: 3, wordBreak: 'break-all' }}>
              {shareUrl}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10 }}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void handleCopy()}
            className="btn-secondary"
            style={{ flex: 1 }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? 'コピー済み' : 'リンクをコピー'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void handleNativeShare()}
            className="btn-primary"
            style={{ flex: 1 }}
          >
            <Share2 size={15} />
            <span>共有する</span>
          </motion.button>
        </div>
      </div>
    </BottomSheet>
  );
}
