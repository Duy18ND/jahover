import { useLayoutEffect, useRef, useState } from 'react';
import type { DictionaryStatus } from '../../core/db/import.ts';
import type { LookupEntry } from '../../core/japanese/lookup.ts';
import type { SaveWordPayload } from '../../core/messages.ts';
import type { Sense, TermRecord } from '../../tools/data-pipeline/types.ts';
import { KanjiDrawer, type KanjiViewState } from './KanjiDrawer.tsx';
import { formatPos, isKanjiChar } from './posLabels.ts';
import { computePopupPosition, type RectLike } from './position.ts';

/** Mở rộng an toàn cho nghĩa Việt (T010) và nhãn JLPT cộng đồng (T006). */
type SenseWithVi = Sense & { vi?: string[] };
type TermWithMeta = TermRecord & { jlpt?: string };

export type PopupViewState =
  | { kind: 'hidden' }
  | {
      kind: 'results';
      matchedText: string;
      sentence: string;
      entries: LookupEntry[];
      anchor: RectLike;
      highlights: RectLike[];
      vertical: boolean;
    }
  | {
      kind: 'not-ready';
      status: DictionaryStatus | null;
      anchor: RectLike;
      vertical: boolean;
    };

export interface HoverPopupProps {
  view: PopupViewState;
  kanji: KanjiViewState | null;
  pinned: boolean;
  hasJaVoice: boolean;
  savedIds: ReadonlySet<number>;
  onTogglePin: () => void;
  onClose: () => void;
  onSpeak: (text: string) => void;
  onSaveWord: (termId: number, payload: SaveWordPayload) => void;
  onSelectKanji: (literal: string) => void;
  onBackFromKanji: () => void;
  onLookupCompound: (word: string) => void;
}

function primaryMeaning(term: TermRecord): string {
  const first = term.senses[0] as SenseWithVi | undefined;
  if (!first) return '';
  if (first.vi?.length) return first.vi.join('; ');
  return first.en.join('; ');
}

function uniquePosLabels(term: TermRecord): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const sense of term.senses) {
    for (const code of sense.pos) {
      const label = formatPos(code);
      if (!seen.has(label)) {
        seen.add(label);
        labels.push(label);
        if (labels.length === 2) return labels;
      }
    }
  }
  return labels;
}

export function HoverPopup({
  view,
  kanji,
  pinned,
  hasJaVoice,
  savedIds,
  onTogglePin,
  onClose,
  onSpeak,
  onSaveWord,
  onSelectKanji,
  onBackFromKanji,
  onLookupCompound,
}: HoverPopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });
  const [expandedEn, setExpandedEn] = useState<ReadonlySet<number>>(() => new Set());

  const isOpen = view.kind !== 'hidden';
  const isEntering = isOpen && !wasOpenRef.current;

  useLayoutEffect(() => {
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Tính lại vị trí kẹp trong khung nhìn mỗi khi dữ liệu, kích thước popup hoặc nút Xem EN đổi (FR-08).
  useLayoutEffect(() => {
    if (view.kind === 'hidden') return;
    const el = popupRef.current;
    if (!el) return;

    const size = {
      width: el.offsetWidth || 352,
      height: el.offsetHeight || 220,
    };
    const next = computePopupPosition(
      view.anchor,
      size,
      { width: window.innerWidth, height: window.innerHeight },
      { vertical: view.vertical },
    );
    setCoords({ left: next.left, top: next.top });
  }, [view, kanji, expandedEn, pinned]);

  if (view.kind === 'hidden') return null;

  const toggleEn = (termId: number) => {
    setExpandedEn((prev) => {
      const next = new Set(prev);
      if (next.has(termId)) next.delete(termId);
      else next.add(termId);
      return next;
    });
  };

  const renderHeadword = (word: string) =>
    [...word].map((char, idx) =>
      isKanjiChar(char) ? (
        <button
          key={idx}
          type="button"
          className="jh-kanji-link"
          title={`Xem chi tiết Kanji ${char}`}
          onClick={() => onSelectKanji?.(char)}
        >
          {char}
        </button>
      ) : (
        <span key={idx}>{char}</span>
      ),
    );

  return (
    <>
      {view.kind === 'results' && view.highlights.length > 0 && (
        <div className="jh-highlight-layer" aria-hidden="true">
          {view.highlights.map((rect, i) => (
            <div
              key={i}
              className="jh-highlight-rect"
              style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
            />
          ))}
        </div>
      )}

      <div
        ref={popupRef}
        className={`jh-popup${isEntering ? ' is-entering' : ''}`}
        style={{ left: coords.left, top: coords.top }}
        role="dialog"
        aria-label="Kết quả tra từ JAHOVER"
      >
        <div className="jh-header">
          <div className="jh-header-meta">
            <span className="tabular">
              {kanji
                ? `Chi tiết Kanji · ${kanji.literal}`
                : view.kind === 'results'
                  ? `${view.entries.length} kết quả khớp`
                  : 'Đang nạp từ điển'}
            </span>
            <span className="jh-badge jh-badge-info" hidden={!pinned}>
              Đã ghim
            </span>
          </div>

          <div className="jh-header-actions">
            <button
              type="button"
              className={`jh-btn jh-btn-icon${pinned ? ' is-active' : ''}`}
              aria-pressed={pinned}
              aria-label="Ghim popup"
              title={pinned ? 'Bỏ ghim (Esc)' : 'Ghim popup để bấm sâu vào Kanji'}
              onClick={onTogglePin}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 17v5" />
                <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1Z" />
              </svg>
            </button>
            <button
              type="button"
              className="jh-btn jh-btn-icon"
              aria-label="Đóng popup"
              title="Đóng (Esc)"
              onClick={onClose}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="jh-body">
          {kanji ? (
            <KanjiDrawer state={kanji} onBack={onBackFromKanji} onLookupCompound={onLookupCompound} />
          ) : view.kind === 'not-ready' ? (
            <DictNotReadyBanner status={view.status} />
          ) : (
            view.entries.map((entry) => {
              const term = entry.term as TermWithMeta;
              const headword = term.kanji.includes(entry.form)
                ? entry.form
                : (term.kanji[0] ?? entry.form);
              const readings = term.kana.filter((k) => k !== headword);
              const speakText = term.kana[0] ?? headword;
              const senses = term.senses as SenseWithVi[];
              const hasVi = senses.some((s) => Boolean(s.vi?.length));
              const showEn = expandedEn.has(term.id);
              const isSaved = savedIds.has(term.id);

              return (
                <article key={term.id} className="jh-entry">
                  <div className="jh-entry-head">
                    <div className="jh-word-group">
                      <div className="jh-headword" lang="ja">
                        {renderHeadword(headword)}
                      </div>
                      {readings.length > 0 && (
                        <div className="jh-reading" lang="ja">
                          {readings.join('・')}
                        </div>
                      )}
                    </div>

                    <div className="jh-entry-actions">
                      {hasJaVoice && (
                        <button
                          type="button"
                          className="jh-btn jh-btn-icon"
                          aria-label={`Phát âm ${headword}`}
                          title="Phát âm (ja-JP)"
                          onClick={() => onSpeak(speakText)}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                          </svg>
                        </button>
                      )}
                      <button
                        type="button"
                        className={`jh-btn jh-btn-icon${isSaved ? ' is-saved' : ''}`}
                        aria-label={isSaved ? `Đã lưu ${headword}` : `Lưu từ ${headword}`}
                        title={isSaved ? 'Đã lưu vào sổ từ' : 'Lưu từ kèm ngữ cảnh'}
                        onClick={() =>
                          onSaveWord(term.id, {
                            term: headword,
                            reading: term.kana[0] ?? '',
                            meaning: primaryMeaning(term),
                            sentence: view.sentence,
                            url: location.href,
                          })
                        }
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill={isSaved ? 'currentColor' : 'none'}
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {entry.reasons.length > 0 && (
                    <div className="jh-chain">
                      <span lang="ja">{view.matchedText}</span>
                      {entry.reasons.map((reason, idx) => (
                        <span key={idx}>← {reason}</span>
                      ))}
                    </div>
                  )}

                  <div className="jh-tags">
                    {uniquePosLabels(term).map((label) => (
                      <span key={label} className="jh-badge jh-badge-neutral">
                        {label}
                      </span>
                    ))}
                    {term.jlpt && (
                      <span className="jh-badge jh-badge-neutral" title="Dữ liệu JLPT cộng đồng mang tính tham khảo">
                        {term.jlpt} · tham khảo
                      </span>
                    )}
                    {hasVi ? (
                      <>
                        <span className="jh-badge jh-badge-warning">dịch máy</span>
                        <button type="button" className="jh-btn" onClick={() => toggleEn(term.id)}>
                          {showEn ? 'Ẩn EN' : 'Xem EN'}
                        </button>
                      </>
                    ) : (
                      <span className="jh-badge jh-badge-info">EN</span>
                    )}
                  </div>

                  <ol className="jh-senses">
                    {senses.slice(0, 4).map((sense, idx) => (
                      <li key={idx}>
                        {sense.vi?.length ? sense.vi.join('; ') : sense.en.join('; ')}
                      </li>
                    ))}
                  </ol>

                  {hasVi && showEn && (
                    <div className="jh-en-box">
                      <strong>JMdict (EN):</strong>{' '}
                      {senses
                        .slice(0, 4)
                        .map((s, i) => `${i + 1}. ${s.en.join('; ')}`)
                        .join(' · ')}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

function DictNotReadyBanner({ status }: { status: DictionaryStatus | null }) {
  const pct =
    status?.state === 'importing' && status.total > 0
      ? Math.round((status.done / status.total) * 100)
      : 0;

  if (status?.state === 'error') {
    return (
      <div className="jh-banner" role="alert">
        <div className="jh-banner-title">Chưa nạp được từ điển offline</div>
        <div>{status.message}</div>
      </div>
    );
  }

  return (
    <div className="jh-banner" role="status">
      <div className="jh-banner-title tabular">
        Từ điển đang được nạp lần đầu{pct > 0 ? ` (${pct}%)` : ''}…
      </div>
      <div className="jh-progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="jh-progress-fill" style={{ width: `${Math.max(pct, 6)}%` }} />
      </div>
      <div>Vui lòng thử trỏ chuột lại sau giây lát (mã: DICT_NOT_READY).</div>
    </div>
  );
}
