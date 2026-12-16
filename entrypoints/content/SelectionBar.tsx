import { useLayoutEffect, useRef, useState } from 'react';
import { computePopupPosition, type RectLike } from './position.ts';
import type { SelectionEvaluation } from './selection.ts';

export type QuickTranslateUiState =
  | { kind: 'idle' }
  | { kind: 'loading'; downloadPercent?: number }
  | { kind: 'ready'; text: string; source: string }
  | { kind: 'unavailable'; message: string }
  | { kind: 'notice'; message: string };

export interface SelectionBarState {
  evaluation: SelectionEvaluation;
  anchor: RectLike;
  translate: QuickTranslateUiState;
}

export interface SelectionBarProps {
  state: SelectionBarState | null;
  hasJaVoice: boolean;
  onQuickTranslate: () => void;
  onAnalyzeGrammar: () => void;
  onSpeak: (text: string) => void;
  onClose: () => void;
}

export function SelectionBar({
  state,
  hasJaVoice,
  onQuickTranslate,
  onAnalyzeGrammar,
  onSpeak,
  onClose,
}: SelectionBarProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    if (!state) return;
    const el = wrapRef.current;
    if (!el) return;
    const size = {
      width: el.offsetWidth || 280,
      height: el.offsetHeight || 40,
    };
    const pos = computePopupPosition(
      state.anchor,
      size,
      { width: window.innerWidth, height: window.innerHeight },
      { gap: 10 },
    );
    setCoords({ left: pos.left, top: pos.top });
  }, [state]);

  if (!state) return null;

  const { evaluation, translate } = state;

  if (evaluation.kind === 'too-long') {
    return (
      <div
        ref={wrapRef}
        className="jh-selection-wrap"
        style={{ left: coords.left, top: coords.top }}
        role="status"
        aria-live="polite"
      >
        <div className="jh-banner jh-too-long-banner">
          <div className="jh-too-long-row">
            <span className="jh-banner-title tabular">
              Quá giới hạn {evaluation.limit} ký tự ({evaluation.charCount}/{evaluation.limit})
            </span>
            <button
              type="button"
              className="jh-btn jh-btn-icon"
              aria-label="Đóng cảnh báo"
              title="Đóng (Esc)"
              onClick={onClose}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
          <div>Mã lỗi TEXT_TOO_LONG. Hãy chọn đoạn ngắn hơn để dịch hoặc phân tích ngữ pháp.</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="jh-selection-wrap"
      style={{ left: coords.left, top: coords.top }}
    >
      <div className="jh-floating-bar" role="toolbar" aria-label="Thao tác với đoạn tiếng Nhật đã chọn">
        <button
          type="button"
          className="jh-btn jh-btn-secondary"
          disabled={translate.kind === 'loading'}
          onClick={onQuickTranslate}
        >
          {translate.kind === 'loading' ? 'Đang dịch…' : 'Dịch nhanh'}
        </button>
        <span className="jh-bar-divider" aria-hidden="true" />
        <button
          type="button"
          className="jh-btn jh-btn-primary"
          onClick={onAnalyzeGrammar}
        >
          Phân tích ngữ pháp ↗
        </button>
        <button
          type="button"
          className="jh-btn jh-btn-icon"
          aria-label="Đóng thanh bôi đen"
          title="Đóng (Esc)"
          onClick={onClose}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      {translate.kind !== 'idle' && (
        <div className="jh-translate-card" role="region" aria-label="Kết quả dịch nhanh">
          {translate.kind === 'loading' && (
            <>
              <div className="jh-translate-head">
                <span className="jh-badge jh-badge-neutral tabular">
                  {typeof translate.downloadPercent === 'number'
                    ? `Đang tải model dịch (${translate.downloadPercent}%)…`
                    : 'Đang dịch cục bộ…'}
                </span>
                <span className="tabular jh-muted" style={{ fontSize: 11 }}>
                  {evaluation.charCount}/{evaluation.limit} ký tự
                </span>
              </div>
              <div className="jh-skeleton" style={{ height: 14, width: '92%' }} />
              <div className="jh-skeleton" style={{ height: 14, width: '68%' }} />
            </>
          )}

          {translate.kind === 'ready' && (
            <>
              <div className="jh-translate-head">
                <div className="jh-translate-meta">
                  <span className="jh-badge jh-badge-info">{translate.source}</span>
                  <span className="jh-badge jh-badge-warning">dịch máy</span>
                  <span className="tabular jh-muted" style={{ fontSize: 11 }}>
                    {evaluation.charCount}/{evaluation.limit} ký tự
                  </span>
                </div>
                {hasJaVoice && (
                  <button
                    type="button"
                    className="jh-btn jh-btn-icon"
                    aria-label="Phát âm câu đã chọn"
                    title="Phát âm (ja-JP)"
                    onClick={() => onSpeak(evaluation.text)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    </svg>
                  </button>
                )}
              </div>
              <div className="jh-translate-result">{translate.text}</div>
              <div className="jh-translate-footer">
                <span className="jh-muted">Cần bóc tách trợ từ &amp; mẫu ngữ pháp?</span>
                <button type="button" className="jh-btn jh-back-btn" onClick={onAnalyzeGrammar}>
                  Mở Side Panel →
                </button>
              </div>
            </>
          )}

          {translate.kind === 'unavailable' && (
            <div className="jh-banner">
              <div className="jh-banner-title">Chrome Translator API chưa sẵn sàng</div>
              <div>
                {translate.message} JAHOVER <strong>không tự gửi</strong> đoạn chữ này ra ngoài.
              </div>
              <div className="jh-banner-actions">
                <button type="button" className="jh-btn jh-btn-primary" onClick={onAnalyzeGrammar}>
                  Dùng nguồn AI ở Side Panel ↗
                </button>
              </div>
            </div>
          )}

          {translate.kind === 'notice' && (
            <div className="jh-banner">
              <div className="jh-banner-title">Thông báo</div>
              <div>{translate.message}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
