import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-teal-200 bg-teal-50 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 whitespace-nowrap ${
          compact ? 'px-3 py-1.5' : 'w-full px-3.5 py-2.5'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Cài đặt ứng dụng</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap ${
            compact ? 'px-3 py-1.5' : 'w-full px-3.5 py-2.5'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0 text-teal-700" />
          <span>Thêm vào Màn hình chính</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-t-2xl border border-slate-200 bg-white p-6 shadow-xl sm:rounded-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Cài đặt trên iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Đóng"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600">
                <li>
                  1. Nhấn vào nút <strong>Chia sẻ (Share)</strong> ở thanh dưới của Safari.
                </li>
                <li>
                  2. Kéo xuống và chọn <strong>Thêm vào Màn hình chính</strong>.
                </li>
                <li>
                  3. Nhấn <strong>Thêm</strong> để sử dụng ngoại tuyến như ứng dụng gốc.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-lg bg-teal-700 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
