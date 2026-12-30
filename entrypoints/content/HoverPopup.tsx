import { useLayoutEffect, useRef, useState } from 'react';
import type { DictionaryStatus } from '../../core/db/import.ts';
import { matchOfflineGrammar } from '../../core/japanese/grammarCatalog.ts';
import type { LookupEntry } from '../../core/japanese/lookup.ts';
import { buildSentenceReading, buildSentenceRomaji, kanaToRomaji } from '../../core/japanese/romaji.ts';
import {
  mergeStudyVocabulary,
  primaryHanViet,
  type PhraseOfflineStudy,
  type StudyVocabItem,
} from '../../core/japanese/study.ts';
import type { ErrorCode, SaveWordPayload } from '../../core/messages.ts';
import type { GrammarResult } from '../../core/grammar/prompt.ts';
import type { KanjiRecord, Sense, TermRecord } from '../../tools/data-pipeline/types.ts';
import { KanjiDrawer, type KanjiViewState } from './KanjiDrawer.tsx';
import { formatPos, isKanjiChar } from './posLabels.ts';
import { computePopupPosition, type RectLike } from './position.ts';

type SenseWithVi = Sense & { vi?: string[] };
type TermWithMeta = TermRecord & { jlpt?: string };

export type StudyModalMode = 'phrase' | 'sentence';

export type InlineAiState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; result: GrammarResult; sourceLabel: string; cached: boolean }
  | { kind: 'no_key' }
  | { kind: 'needs_consent'; destination: string }
  | { kind: 'error'; errorCode: ErrorCode; message: string };

export type PopupViewState =
  | { kind: 'hidden' }
  | {
      kind: 'too-long';
      charCount: number;
      limit: number;
      anchor: RectLike;
    }
  | {
      kind: 'results';
      mode: StudyModalMode;
      /** Chuỗi từ/cụm đang bôi sáng trên trang (vd: `から5`, `食べられなかった`, `新商品`). */
      matchedText: string;
      /** Toàn bộ câu chứa từ/cụm đó. */
      sentence: string;
      getSentence?: () => string;
      entries: LookupEntry[];
      /** Phân tích ghép cụm offline cho `matchedText` (đặc biệt hữu ích cho cụm ghép số/trợ từ như `から5`). */
      phraseOffline?: PhraseOfflineStudy | null;
      /** Bản dịch cục bộ (Chrome Translator API) cho cụm hoặc câu nếu có. */
      localTranslation?: { text: string; source: string } | null;
      /** Phân tích từ vựng & chữ Hán offline cho toàn câu. */
      sentenceOffline?: { phrase: PhraseOfflineStudy; kanji: KanjiRecord[] } | null;
      /** Kết quả AI ngữ cảnh cho chế độ `Cả câu` (chạy qua Background Service Worker). */
      sentenceAi: InlineAiState;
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
  entryKanji?: readonly KanjiRecord[];
  pinned: boolean;
  hasJaVoice: boolean;
  savedIds: ReadonlySet<number>;
  savedVocabKeys?: ReadonlySet<string>;
  onSwitchMode: (mode: StudyModalMode) => void;
  onAcceptAiConsent: () => void;
  onRetrySentenceAi: () => void;
  onTogglePin: () => void;
  onClose: () => void;
  onSpeak: (text: string) => void;
  onSaveWord: (termId: number, payload: SaveWordPayload, vocabKey?: string) => void;
  onSelectKanji: (literal: string) => void;
  onBackFromKanji: () => void;
  onLookupCompound: (word: string) => void;
  onAnalyzeSentence?: (sentence: string) => void;
}

function primaryMeaning(term: TermRecord): string {
  const first = term.senses[0] as SenseWithVi | undefined;
  if (!first) return '';
  if (first.vi?.length) return first.vi.join('; ');
  return first.en.join('; ');
}

function conciseMeaningsSummary(term: TermRecord): string {
  const senses = (term.senses as SenseWithVi[]).slice(0, 2);
  if (senses.length === 0) return '';
  if (senses.length === 1) {
    const s = senses[0]!;
    return (s.vi?.length ? s.vi.slice(0, 3) : s.en.slice(0, 3)).join('; ');
  }
  return senses
    .map((s, idx) => `${idx + 1}. ${(s.vi?.length ? s.vi.slice(0, 2) : s.en.slice(0, 2)).join('; ')}`)
    .join(' · ');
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

function wordHanViet(word: string, kanjiByLiteral: ReadonlyMap<string, KanjiRecord>): string {
  const parts: string[] = [];
  let prev: string | null = null;
  for (const ch of word) {
    let target: string | null = null;
    if (ch === '々' && prev) {
      target = prev;
    } else if (ch !== '々' && isKanjiChar(ch)) {
      target = ch;
      prev = ch;
    } else {
      prev = null;
    }
    if (target) {
      const rec = kanjiByLiteral.get(target);
      const hv = rec ? primaryHanViet(target, rec.hanViet) : '';
      if (hv) parts.push(hv);
    }
  }
  return parts.join(' ');
}

function SpeakerSvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function BookmarkSvg({ filled }: { filled: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  );
}

export function HoverPopup({
  view,
  kanji,
  entryKanji = [],
  pinned,
  hasJaVoice,
  savedIds,
  savedVocabKeys,
  onSwitchMode,
  onAcceptAiConsent,
  onRetrySentenceAi,
  onTogglePin,
  onClose,
  onSpeak,
  onSaveWord,
  onSelectKanji,
  onBackFromKanji,
  onLookupCompound,
  onAnalyzeSentence,
}: HoverPopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const [coords, setCoords] = useState<{ left: number; top: number; maxHeight?: number }>({
    left: -9999,
    top: -9999,
  });
  const [expandedEn, setExpandedEn] = useState<ReadonlySet<number>>(() => new Set());

  const isOpen = view.kind !== 'hidden';
  const isEntering = isOpen && !wasOpenRef.current;
  const currentMode = view.kind === 'results' ? view.mode : 'phrase';
  const currentMatched = view.kind === 'results' ? view.matchedText : '';

  useLayoutEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [currentMode, currentMatched, kanji?.literal]);

  useLayoutEffect(() => {
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useLayoutEffect(() => {
    if (view.kind === 'hidden') return;
    const el = popupRef.current;
    if (!el) return;

    const gap = 10;
    const margin = 8;
    const isVertical = 'vertical' in view ? view.vertical : false;
    const preferredCap =
      view.kind === 'results' && view.mode === 'phrase' && !kanji ? 376 : 424;

    let dynamicCap = preferredCap;
    if (!isVertical) {
      const spaceBelow = window.innerHeight - view.anchor.bottom - margin - gap;
      const spaceAbove = view.anchor.top - margin - gap;
      const bestSpace = Math.max(spaceBelow, spaceAbove);
      if (bestSpace >= 190) {
        dynamicCap = Math.min(preferredCap, Math.floor(bestSpace));
      }
    }

    el.style.maxHeight = `${dynamicCap}px`;

    const size = {
      width: el.offsetWidth || 352,
      height: Math.min(el.offsetHeight || 240, dynamicCap),
    };
    const next = computePopupPosition(
      view.anchor,
      size,
      { width: window.innerWidth, height: window.innerHeight },
      { vertical: isVertical, margin, gap },
    );
    setCoords({ left: next.left, top: next.top, maxHeight: dynamicCap });
  }, [view, kanji, expandedEn, pinned, entryKanji.length]);

  if (view.kind === 'hidden') return null;

  if (view.kind === 'too-long') {
    return (
      <div
        ref={popupRef}
        className="jh-selection-wrap"
        style={{ left: coords.left, top: coords.top }}
        role="status"
        aria-live="polite"
      >
        <div className="jh-banner jh-too-long-banner">
          <div className="jh-too-long-row">
            <span className="jh-banner-title tabular">
              Quá giới hạn {view.limit} ký tự ({view.charCount}/{view.limit})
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
      isKanjiChar(char) && char !== '々' ? (
        <button
          key={idx}
          type="button"
          className="jh-kanji-link"
          title={`Xem chi tiết Kanji ${char}`}
          onClick={() => onSelectKanji(char)}
        >
          {char}
        </button>
      ) : (
        <span key={idx}>{char}</span>
      ),
    );

  const resolveFullSentence = () =>
    view.kind === 'results' ? (view.getSentence?.() || view.sentence) : '';

  const activeMode: StudyModalMode = view.kind === 'results' ? view.mode : 'phrase';

  return (
    <>
      {view.kind === 'results' && view.highlights.length > 0 && (
        <div className="jh-highlight-layer" aria-hidden="true">
          {view.highlights.map((rect, i) => (
            <div
              key={i}
              className="jh-highlight-rect"
              style={{
                left: rect.left - 2,
                top: rect.top - 1,
                width: rect.width + 4,
                height: rect.height + 2,
              }}
            />
          ))}
        </div>
      )}

      <div
        ref={popupRef}
        className={`jh-popup${isEntering ? ' is-entering' : ''}`}
        style={{
          left: coords.left,
          top: coords.top,
          ...(coords.maxHeight ? { maxHeight: coords.maxHeight } : {}),
        }}
        role="dialog"
        aria-label="Kết quả tra từ JAHOVER"
      >
        <div className="jh-header">
          <div className="jh-header-meta">
            <span className="jh-logo-badge" lang="ja" aria-hidden="true">
              訳
            </span>
            {kanji ? (
              <span className="jh-kanji-header-title tabular">Chi tiết Kanji · {kanji.literal}</span>
            ) : view.kind === 'results' ? (
              <div className="jh-mode-switch" role="tablist" aria-label="Phạm vi dịch và giải thích">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === 'phrase'}
                  className={`jh-mode-tab${activeMode === 'phrase' ? ' is-active' : ''}`}
                  onClick={() => onSwitchMode('phrase')}
                >
                  Từ / Cụm
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === 'sentence'}
                  className={`jh-mode-tab${activeMode === 'sentence' ? ' is-active' : ''}`}
                  onClick={() => onSwitchMode('sentence')}
                >
                  Cả câu
                </button>
              </div>
            ) : (
              <span className="tabular">Đang nạp từ điển</span>
            )}
          </div>

          <div className="jh-header-actions">
            {view.kind === 'results' && onAnalyzeSentence && (
              <button
                type="button"
                className="jh-btn jh-btn-icon"
                aria-label="Phân tích ngữ pháp ↗"
                title="Mở rộng sang thanh Side Panel bên phải"
                onClick={() => onAnalyzeSentence(resolveFullSentence())}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M7 17 17 7" />
                  <path d="M8 7h9v9" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className={`jh-btn jh-btn-icon${pinned ? ' is-active' : ''}`}
              aria-pressed={pinned}
              aria-label="Ghim popup"
              title={pinned ? 'Bỏ ghim (Esc)' : 'Ghim cố định Modal'}
              onClick={onTogglePin}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div ref={bodyRef} className="jh-body">
          {kanji ? (
            <KanjiDrawer state={kanji} onBack={onBackFromKanji} onLookupCompound={onLookupCompound} />
          ) : view.kind === 'not-ready' ? (
            <DictNotReadyBanner status={view.status} />
          ) : activeMode === 'phrase' ? (
            <PhraseModeBody
              view={view}
              entryKanji={entryKanji}
              hasJaVoice={hasJaVoice}
              savedIds={savedIds}
              savedVocabKeys={savedVocabKeys}
              expandedEn={expandedEn}
              onToggleEn={toggleEn}
              onSwitchToSentence={() => onSwitchMode('sentence')}
              renderHeadword={renderHeadword}
              resolveFullSentence={resolveFullSentence}
              onSpeak={onSpeak}
              onSaveWord={onSaveWord}
              onSelectKanji={onSelectKanji}
            />
          ) : (
            <SentenceModeBody
              view={view}
              entryKanji={entryKanji}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              renderHeadword={renderHeadword}
              resolveFullSentence={resolveFullSentence}
              onSpeak={onSpeak}
              onSaveWord={onSaveWord}
              onSelectKanji={onSelectKanji}
              onAcceptAiConsent={onAcceptAiConsent}
              onRetrySentenceAi={onRetrySentenceAi}
              onAnalyzeSentence={onAnalyzeSentence}
            />
          )}
        </div>
      </div>
    </>
  );
}

function PhraseModeBody({
  view,
  entryKanji,
  hasJaVoice,
  savedIds,
  savedVocabKeys,
  expandedEn,
  onToggleEn,
  onSwitchToSentence,
  renderHeadword,
  resolveFullSentence,
  onSpeak,
  onSaveWord,
  onSelectKanji,
}: {
  view: Extract<PopupViewState, { kind: 'results' }>;
  entryKanji: readonly KanjiRecord[];
  hasJaVoice: boolean;
  savedIds: ReadonlySet<number>;
  savedVocabKeys?: ReadonlySet<string>;
  expandedEn: ReadonlySet<number>;
  onToggleEn: (termId: number) => void;
  onSwitchToSentence: () => void;
  renderHeadword: (word: string) => React.ReactNode;
  resolveFullSentence: () => string;
  onSpeak: (text: string) => void;
  onSaveWord: (termId: number, payload: SaveWordPayload, vocabKey?: string) => void;
  onSelectKanji: (literal: string) => void;
}) {
  const kanjiMap = new Map(entryKanji.map((k) => [k.literal, k]));
  const topEntry = view.entries[0];
  const isCompoundPhrase =
    !topEntry || topEntry.matchedLength < view.matchedText.length;

  const topTerm = topEntry?.term as TermWithMeta | undefined;
  const singleHeadword =
    topTerm && !isCompoundPhrase
      ? topTerm.kanji.includes(topEntry.form)
        ? topEntry.form
        : (topTerm.kanji[0] ?? topEntry.form)
      : view.matchedText;

  const singleReadings =
    topTerm && !isCompoundPhrase ? topTerm.kana.filter((k) => k !== singleHeadword) : [];
  const displayReading = isCompoundPhrase
    ? (view.phraseOffline?.reading || view.matchedText)
    : (singleReadings.join('・') || topTerm?.kana[0] || '');
  const displayRomaji = isCompoundPhrase
    ? (view.phraseOffline?.romaji || kanaToRomaji(displayReading || view.matchedText))
    : kanaToRomaji(topTerm?.kana[0] ?? singleHeadword);
  const hanViet = wordHanViet(singleHeadword, kanjiMap);

  const viText = isCompoundPhrase
    ? (view.localTranslation?.text || view.phraseOffline?.glossVi || (topTerm ? primaryMeaning(topTerm) : ''))
    : (topTerm ? conciseMeaningsSummary(topTerm) : (view.localTranslation?.text || ''));

  const fullSentence = resolveFullSentence();
  const hasDistinctFullSentence =
    Boolean(fullSentence.trim()) && fullSentence.trim() !== view.matchedText.trim();
  const directGrammarNotes = matchOfflineGrammar(view.matchedText, fullSentence, 2);
  const grammarNotes =
    directGrammarNotes.length > 0
      ? directGrammarNotes
      : hasDistinctFullSentence
        ? matchOfflineGrammar(fullSentence, fullSentence, 2)
        : [];
  const isSentenceGrammarFallback = directGrammarNotes.length === 0 && grammarNotes.length > 0;

  const displayKanji =
    entryKanji.length > 0
      ? entryKanji.slice(0, 4)
      : (view.sentenceOffline?.kanji.slice(0, 4) ?? []);
  const isSentenceKanjiFallback = entryKanji.length === 0 && displayKanji.length > 0;

  const phraseVocab = isCompoundPhrase ? (view.phraseOffline?.vocab.slice(0, 4) ?? []) : [];
  const secondaryEntries =
    !isCompoundPhrase && topEntry
      ? view.entries
          .slice(1)
          .filter((e) => e.matchedLength === topEntry.matchedLength)
          .slice(0, 1)
      : [];

  const isTopSaved = topTerm ? savedIds.has(topTerm.id) : false;
  const topSenses = (topTerm?.senses ?? []) as SenseWithVi[];
  const topHasVi = topSenses.some((s) => Boolean(s.vi?.length));
  const topShowEn = topTerm ? expandedEn.has(topTerm.id) : false;
  const posLabels = !isCompoundPhrase && topTerm ? uniquePosLabels(topTerm).slice(0, 1) : [];

  return (
    <>
      {/* Khối Từ / Cụm gọn 1 ánh nhìn */}
      <div className="jh-hero-block">
        <div className="jh-entry-head">
          <div className="jh-word-group">
            <div className="jh-word-topline">
              <div className="jh-headword" lang="ja">
                {renderHeadword(singleHeadword)}
              </div>
              {hanViet && <span className="jh-badge jh-badge-seal">{hanViet}</span>}
              {posLabels.map((label) => (
                <span key={label} className="jh-badge jh-badge-neutral">
                  {label}
                </span>
              ))}
            </div>
            {(displayReading || displayRomaji) && (
              <div className="jh-phonetic-inline">
                {displayReading && (
                  <span className="jh-reading" lang="ja">
                    {displayReading}
                  </span>
                )}
                {displayReading && displayRomaji && (
                  <span className="jh-phonetic-dot" aria-hidden="true">·</span>
                )}
                {displayRomaji && <span className="jh-romaji">{displayRomaji}</span>}
              </div>
            )}
          </div>

          <div className="jh-entry-actions">
            {hasJaVoice && (
              <button
                type="button"
                className="jh-speaker-box"
                aria-label={`Phát âm ${singleHeadword}`}
                title="Phát âm (ja-JP)"
                onClick={() => onSpeak(topTerm && !isCompoundPhrase ? (topTerm.kana[0] ?? singleHeadword) : view.matchedText)}
              >
                <SpeakerSvg />
              </button>
            )}
            {topTerm && !isCompoundPhrase && (
              <button
                type="button"
                className={`jh-speaker-box${isTopSaved ? ' is-saved' : ''}`}
                aria-label={isTopSaved ? `Đã lưu ${singleHeadword}` : `Lưu từ ${singleHeadword}`}
                title={isTopSaved ? 'Đã lưu vào sổ từ' : 'Lưu từ kèm câu ngữ cảnh'}
                onClick={() =>
                  onSaveWord(topTerm.id, {
                    term: singleHeadword,
                    reading: topTerm.kana[0] ?? '',
                    meaning: primaryMeaning(topTerm),
                    sentence: fullSentence,
                    url: location.href,
                  })
                }
              >
                <BookmarkSvg filled={isTopSaved} />
              </button>
            )}
          </div>
        </div>

        {!isCompoundPhrase && topEntry && topEntry.reasons.length > 0 && (
          <div className="jh-chain">
            <span lang="ja">{view.matchedText}</span>
            {topEntry.reasons.map((reason, idx) => (
              <span key={idx}>← {reason}</span>
            ))}
          </div>
        )}
      </div>

      {/* Nghĩa Tiếng Việt súc tích, nổi bật */}
      <div className="jh-vi-card jh-vi-card-compact">
        <div className="jh-vi-main-row">
          <div className="jh-vi-text">{viText || 'Đang tra nghĩa…'}</div>
          {!isCompoundPhrase && topTerm && topHasVi && (
            <button type="button" className="jh-btn jh-en-toggle" onClick={() => onToggleEn(topTerm.id)}>
              {topShowEn ? 'Ẩn EN' : 'EN'}
            </button>
          )}
        </div>

        {!isCompoundPhrase && topTerm && topHasVi && topShowEn && (
          <div className="jh-en-box">
            {topSenses
              .slice(0, 3)
              .map((s, i) => `${i + 1}. ${s.en.join('; ')}`)
              .join(' · ')}
          </div>
        )}
      </div>

      {/* Cụm Từ vựng · Chữ Hán · Ngữ pháp thu gọn */}
      {(phraseVocab.length > 0 ||
        secondaryEntries.length > 0 ||
        displayKanji.length > 0 ||
        grammarNotes.length > 0 ||
        hasDistinctFullSentence) && (
        <div className="jh-compact-study">
          {phraseVocab.length > 0 && (
            <VocabCardList
              items={phraseVocab}
              sentence={fullSentence}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveWord={onSaveWord}
            />
          )}

          {secondaryEntries.map((entry) => {
            const term = entry.term;
            const hw = term.kanji.includes(entry.form) ? entry.form : (term.kanji[0] ?? entry.form);
            const rd = term.kana[0] ?? '';
            const hv = wordHanViet(hw, kanjiMap);
            return (
              <div key={term.id} className="jh-vocab-row">
                <span className="jh-vocab-word" lang="ja">{renderHeadword(hw)}</span>
                {rd && rd !== hw && <span className="jh-vocab-reading" lang="ja">{rd}</span>}
                {hv && <span className="jh-hv-pill">{hv}</span>}
                <span className="jh-vocab-meaning-inline">{primaryMeaning(term)}</span>
              </div>
            );
          })}

          {displayKanji.length > 0 && (
            <div className="jh-subsection">
              <div className="jh-subsection-title">
                {isSentenceKanjiFallback ? 'Chữ Hán trong câu' : 'Chữ Hán'}
              </div>
              <KanjiTwoColGrid kanjiList={displayKanji} onSelectKanji={onSelectKanji} />
            </div>
          )}

          {grammarNotes.length > 0 && (
            <div className="jh-subsection">
              <div className="jh-subsection-title">
                <span className="jh-spark-icon" aria-hidden="true">✨</span>{' '}
                {isSentenceGrammarFallback ? 'Ngữ pháp trong câu' : 'Ngữ pháp & trợ từ'}
              </div>
              <div className="jh-grammar-list">
                {grammarNotes.map((note) => (
                  <div key={note.id} className="jh-grammar-card jh-grammar-card-compact">
                    <div className="jh-grammar-card-head">
                      <span className="jh-pattern-pill" lang="ja">{note.pattern}</span>
                      <span className="jh-pattern-title">{note.title}</span>
                    </div>
                    <div className="jh-pattern-desc jh-clamp-2">{note.explanation}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {hasDistinctFullSentence && (
            <button
              type="button"
              className="jh-sentence-footer-btn"
              onClick={onSwitchToSentence}
            >
              <span>Dịch &amp; giải thích Cả câu →</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

function SentenceModeBody({
  view,
  entryKanji,
  hasJaVoice,
  savedVocabKeys,
  renderHeadword,
  resolveFullSentence,
  onSpeak,
  onSaveWord,
  onSelectKanji,
  onAcceptAiConsent,
  onRetrySentenceAi,
  onAnalyzeSentence,
}: {
  view: Extract<PopupViewState, { kind: 'results' }>;
  entryKanji: readonly KanjiRecord[];
  hasJaVoice: boolean;
  savedVocabKeys?: ReadonlySet<string>;
  renderHeadword: (word: string) => React.ReactNode;
  resolveFullSentence: () => string;
  onSpeak: (text: string) => void;
  onSaveWord: (termId: number, payload: SaveWordPayload, vocabKey?: string) => void;
  onSelectKanji: (literal: string) => void;
  onAcceptAiConsent: () => void;
  onRetrySentenceAi: () => void;
  onAnalyzeSentence?: (sentence: string) => void;
}) {
  const [showRomaji, setShowRomaji] = useState(false);
  const [showAllVocab, setShowAllVocab] = useState(false);
  const [sectionFilter, setSectionFilter] = useState<'all' | 'vocab' | 'kanji' | 'grammar'>('all');

  const fullSentence = resolveFullSentence();
  const aiResult = view.sentenceAi.kind === 'ok' ? view.sentenceAi.result : null;
  const offlinePhrase = view.sentenceOffline?.phrase ?? null;
  const kanjiList = view.sentenceOffline?.kanji ?? entryKanji;
  const kanjiMap = new Map(kanjiList.map((k) => [k.literal, k]));

  const sentenceReading = aiResult
    ? buildSentenceReading(aiResult.chunks)
    : (offlinePhrase?.reading || '');
  const sentenceRomaji = aiResult
    ? buildSentenceRomaji(aiResult.chunks)
    : (offlinePhrase?.romaji || kanaToRomaji(sentenceReading));

  const vocabItems = mergeStudyVocabulary(
    aiResult?.vocabulary,
    offlinePhrase?.vocab ?? [],
    kanjiMap,
  );
  const visibleVocab =
    sectionFilter === 'vocab' || showAllVocab ? vocabItems : vocabItems.slice(0, 5);

  const offlineGrammar = matchOfflineGrammar(fullSentence, fullSentence, 4);
  const grammarCount = aiResult
    ? aiResult.patterns.length + aiResult.particles.length
    : offlineGrammar.length;

  let viTranslation = '';
  let viSourceLabel = 'Từ điển offline';
  if (aiResult) {
    viTranslation = aiResult.natural;
    viSourceLabel = 'Theo ngữ cảnh bài đọc';
  } else if (view.localTranslation?.text) {
    viTranslation = view.localTranslation.text;
    viSourceLabel = view.sentenceAi.kind === 'loading' ? 'Dịch nhanh · đang làm sâu AI…' : view.localTranslation.source;
  } else if (view.sentenceAi.kind === 'loading') {
    viTranslation = 'Đang dịch câu theo ngữ cảnh…';
    viSourceLabel = 'Đang dịch AI…';
  } else if (offlinePhrase?.glossVi && fullSentence.length <= 18) {
    viTranslation = offlinePhrase.glossVi;
    viSourceLabel = 'Ghép nghĩa từ điển';
  } else {
    viTranslation = 'Bật nguồn AI trong Cài đặt để dịch mượt cả câu — từ vựng, chữ Hán & ngữ pháp đã tách sẵn bên dưới.';
    viSourceLabel = 'Phân tích offline';
  }

  return (
    <>
      {/* Khối Câu gốc gọn gàng + Nghĩa Tiếng Việt đưa sát lên đầu */}
      <div className="jh-hero-block">
        <div className="jh-entry-head">
          <div className="jh-sentence-jp" lang="ja">
            {renderHeadword(fullSentence)}
          </div>
          {hasJaVoice && (
            <div className="jh-entry-actions">
              <button
                type="button"
                className="jh-speaker-box"
                aria-label="Phát âm cả câu"
                title="Phát âm cả câu (ja-JP)"
                onClick={() => onSpeak(fullSentence)}
              >
                <SpeakerSvg />
              </button>
            </div>
          )}
        </div>

        {sentenceReading && (
          <div className="jh-sentence-reading-row">
            <div className="jh-sentence-reading" lang="ja">
              {sentenceReading}
            </div>
            {sentenceRomaji && (
              <button
                type="button"
                className={`jh-romaji-chip${showRomaji ? ' is-active' : ''}`}
                onClick={() => setShowRomaji((v) => !v)}
              >
                Romaji
              </button>
            )}
          </div>
        )}
        {showRomaji && sentenceRomaji && <div className="jh-sentence-romaji">{sentenceRomaji}</div>}
      </div>

      {/* Nghĩa Tiếng Việt gọn & dễ đọc ngay đầu */}
      <div className="jh-vi-card jh-vi-card-compact">
        <div className="jh-section-row">
          <span className="jh-section-kicker">TIẾNG VIỆT</span>
          <span className="jh-source-pill">{viSourceLabel}</span>
        </div>
        <div className="jh-vi-text">{viTranslation || 'Chưa có bản dịch cho câu này.'}</div>

        {view.sentenceAi.kind === 'needs_consent' && (
          <div className="jh-inline-ai-bar">
            <span>Gửi câu tới {view.sentenceAi.destination} để dịch sâu?</span>
            <button type="button" className="jh-btn jh-btn-primary" onClick={onAcceptAiConsent}>
              Đồng ý
            </button>
          </div>
        )}

        {view.sentenceAi.kind === 'no_key' && onAnalyzeSentence && (
          <div className="jh-inline-ai-bar">
            <span>Chưa gắn API key AI.</span>
            <button type="button" className="jh-btn jh-sidepanel-btn" onClick={() => onAnalyzeSentence(fullSentence)}>
              Cấu hình AI ↗
            </button>
          </div>
        )}

        {view.sentenceAi.kind === 'error' && (
          <div className="jh-inline-ai-bar">
            <span>{view.sentenceAi.message}</span>
            <button type="button" className="jh-btn jh-sidepanel-btn" onClick={onRetrySentenceAi}>
              Thử lại
            </button>
          </div>
        )}
      </div>

      {/* Thanh lọc nhanh Từ vựng · Chữ Hán · Ngữ pháp giúp Modal luôn gọn */}
      <div className="jh-compact-study">
        <div className="jh-subfilter-bar" role="tablist" aria-label="Lọc mục giải thích câu">
          <button
            type="button"
            className={`jh-subfilter-pill${sectionFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => setSectionFilter('all')}
          >
            Tất cả
          </button>
          {vocabItems.length > 0 && (
            <button
              type="button"
              className={`jh-subfilter-pill${sectionFilter === 'vocab' ? ' is-active' : ''}`}
              onClick={() => setSectionFilter('vocab')}
            >
              Từ vựng ({vocabItems.length})
            </button>
          )}
          {kanjiList.length > 0 && (
            <button
              type="button"
              className={`jh-subfilter-pill${sectionFilter === 'kanji' ? ' is-active' : ''}`}
              onClick={() => setSectionFilter('kanji')}
            >
              Chữ Hán ({kanjiList.length})
            </button>
          )}
          {grammarCount > 0 && (
            <button
              type="button"
              className={`jh-subfilter-pill${sectionFilter === 'grammar' ? ' is-active' : ''}`}
              onClick={() => setSectionFilter('grammar')}
            >
              Ngữ pháp ({grammarCount})
            </button>
          )}
        </div>

        {(sectionFilter === 'all' || sectionFilter === 'vocab') && visibleVocab.length > 0 && (
          <div className="jh-subsection">
            <VocabCardList
              items={visibleVocab}
              sentence={fullSentence}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveWord={onSaveWord}
            />
            {sectionFilter === 'all' && vocabItems.length > 5 && (
              <button
                type="button"
                className="jh-more-link"
                onClick={() => setShowAllVocab((v) => !v)}
              >
                {showAllVocab ? 'Thu gọn từ vựng' : `Xem thêm +${vocabItems.length - 5} từ vựng`}
              </button>
            )}
          </div>
        )}

        {(sectionFilter === 'all' || sectionFilter === 'kanji') && kanjiList.length > 0 && (
          <div className="jh-subsection">
            {sectionFilter === 'all' && <div className="jh-subsection-title">Chữ Hán</div>}
            <KanjiTwoColGrid
              kanjiList={sectionFilter === 'kanji' ? kanjiList : kanjiList.slice(0, 6)}
              onSelectKanji={onSelectKanji}
            />
          </div>
        )}

        {(sectionFilter === 'all' || sectionFilter === 'grammar') && (
          <div className="jh-subsection">
            {sectionFilter === 'all' && (
              <div className="jh-subsection-title">
                <span className="jh-spark-icon" aria-hidden="true">✨</span> Ngữ pháp &amp; trợ từ
              </div>
            )}

            {aiResult && (aiResult.patterns.length > 0 || aiResult.particles.length > 0) ? (
              <div className="jh-grammar-list">
                {aiResult.patterns.map((pat, idx) => (
                  <div key={`pat-${idx}-${pat.pattern}`} className="jh-grammar-card jh-grammar-card-compact">
                    <div className="jh-grammar-card-head">
                      <span className="jh-pattern-pill" lang="ja">{pat.pattern}</span>
                      <span className="jh-pattern-title">{pat.meaning}</span>
                    </div>
                    <div className="jh-pattern-desc">{pat.explanation}</div>
                  </div>
                ))}

                {aiResult.particles.map((pt, idx) => (
                  <div key={`prt-${idx}-${pt.particle}`} className="jh-grammar-card jh-grammar-card-compact">
                    <div className="jh-grammar-card-head">
                      <span className="jh-pattern-pill" lang="ja">Trợ từ {pt.particle}</span>
                      <span className="jh-pattern-desc">{pt.function}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : offlineGrammar.length > 0 ? (
              <div className="jh-grammar-list">
                {offlineGrammar.map((note) => (
                  <div key={note.id} className="jh-grammar-card jh-grammar-card-compact">
                    <div className="jh-grammar-card-head">
                      <span className="jh-pattern-pill" lang="ja">{note.pattern}</span>
                      <span className="jh-pattern-title">{note.title}</span>
                    </div>
                    <div className="jh-pattern-desc jh-clamp-2">{note.explanation}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}

function VocabCardList({
  items,
  sentence,
  hasJaVoice,
  savedVocabKeys,
  onSpeak,
  onSaveWord,
}: {
  items: readonly StudyVocabItem[];
  sentence: string;
  hasJaVoice: boolean;
  savedVocabKeys?: ReadonlySet<string>;
  onSpeak: (text: string) => void;
  onSaveWord: (termId: number, payload: SaveWordPayload, vocabKey?: string) => void;
}) {
  return (
    <div className="jh-vocab-list">
      {items.map((item, idx) => {
        const displayWord = item.baseForm || item.surface;
        const vocabKey = `${displayWord}|${item.reading}`;
        const isSaved = savedVocabKeys?.has(vocabKey) ?? false;

        return (
          <div key={`${idx}-${item.surface}-${item.reading}`} className="jh-vocab-card">
            <div className="jh-vocab-card-top">
              <div className="jh-vocab-card-title">
                <span className="jh-vocab-word" lang="ja">
                  {item.surface}
                </span>
                {item.baseForm && item.baseForm !== item.surface && (
                  <span className="jh-vocab-reading" lang="ja">
                    → {item.baseForm}
                  </span>
                )}
                {item.reading && item.reading !== item.surface && (
                  <span className="jh-vocab-reading" lang="ja">
                    ({item.reading})
                  </span>
                )}
                {item.hanViet && <span className="jh-hv-pill">{item.hanViet}</span>}
              </div>

              <div className="jh-vocab-actions">
                {hasJaVoice && (
                  <button
                    type="button"
                    className="jh-mini-icon"
                    title={`Phát âm ${item.surface}`}
                    aria-label={`Phát âm ${item.surface}`}
                    onClick={() => onSpeak(item.reading || item.surface)}
                  >
                    <SpeakerSvg />
                  </button>
                )}
                <button
                  type="button"
                  className={`jh-mini-icon${isSaved ? ' is-saved' : ''}`}
                  title={isSaved ? 'Đã lưu vào sổ từ' : 'Lưu vào sổ từ Anki'}
                  aria-label={isSaved ? `Đã lưu ${displayWord}` : `Lưu từ ${displayWord}`}
                  onClick={() =>
                    onSaveWord(
                      -1 - idx,
                      {
                        term: displayWord,
                        reading: item.reading,
                        meaning: item.hanViet ? `[${item.hanViet}] ${item.meaning}` : item.meaning,
                        sentence,
                        url: location.href,
                      },
                      vocabKey,
                    )
                  }
                >
                  <BookmarkSvg filled={isSaved} />
                </button>
              </div>
            </div>
            <div className="jh-vocab-meaning">{item.meaning}</div>
          </div>
        );
      })}
    </div>
  );
}

function KanjiTwoColGrid({
  kanjiList,
  onSelectKanji,
}: {
  kanjiList: readonly KanjiRecord[];
  onSelectKanji: (literal: string) => void;
}) {
  return (
    <div className="jh-kanji-grid">
      {kanjiList.map((k) => {
        const hv = primaryHanViet(k.literal, k.hanViet);
        const meaning = k.meaningsVi?.[0] || k.meaningsEn[0] || '';
        return (
          <button
            key={k.literal}
            type="button"
            className="jh-kanji-tile"
            title={`Xem chi tiết Kanji ${k.literal}`}
            onClick={() => onSelectKanji(k.literal)}
          >
            <span className="jh-kanji-tile-glyph" lang="ja">
              {k.literal}
            </span>
            <span className="jh-kanji-tile-body">
              {hv && <strong className="jh-kanji-tile-hv">{hv}</strong>}
              {meaning && <span className="jh-kanji-tile-meaning">{meaning}</span>}
            </span>
          </button>
        );
      })}
    </div>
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
