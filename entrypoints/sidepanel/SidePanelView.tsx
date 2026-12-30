import { useState } from 'react';
import {
  privacyDestination,
  providerBadgeLabel,
  type AIConfig,
} from '../../core/aiConfig.ts';
import type { ChunkRole, GrammarResult } from '../../core/grammar/prompt.ts';
import { containsKanji } from '../../core/japanese/chars.ts';
import { buildSentenceReading, buildSentenceRomaji, kanaToRomaji } from '../../core/japanese/romaji.ts';
import { mergeStudyVocabulary, primaryHanViet, type StudyVocabItem } from '../../core/japanese/study.ts';
import type { ErrorCode, SaveWordPayload } from '../../core/messages.ts';
import type { KanjiRecord } from '../../tools/data-pipeline/types.ts';
import { formatKanjiGrade, kangxiRadicalGlyph, visibleComponents } from '../content/kanjiMeta.ts';
import type { SidePanelState } from './controller.ts';

export type StudySectionFilter = 'all' | 'vocab' | 'grammar';

export interface SidePanelViewProps {
  state: SidePanelState;
  config: AIConfig;
  hasJaVoice: boolean;
  /** Danh sách chữ Hán trong câu hiện tại (tra tức thì từ IndexedDB offline). */
  sentenceKanji?: readonly KanjiRecord[];
  /** Từ vựng tra nhanh từ từ điển offline (hiển thị ngay cả khi đang chờ AI hoặc mất mạng). */
  offlineVocab?: readonly StudyVocabItem[];
  /** Tập khóa `${term}|${reading}` đã được lưu vào Sổ từ trong phiên này. */
  savedVocabKeys?: ReadonlySet<string>;
  onSpeak: (text: string) => void;
  onSaveVocab?: (payload: SaveWordPayload) => void;
  onAcceptPrivacy: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onReanalyze: () => void;
  onDismissAborted: () => void;
  onOpenSettings: () => void;
  /** Số câu trong Lịch sử; không truyền thì ẩn nút Lịch sử. */
  historyCount?: number;
  onOpenHistory?: () => void;
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]';
const btnBase = `inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
const btnPrimarySm = `${btnBase} h-7 px-2.5 bg-accent text-accent-fg hover:bg-accent-hover`;
const btnSecondarySm = `${btnBase} h-7 px-2.5 border border-line-default bg-surface-1 text-ink-primary hover:bg-surface-2`;
const btnDangerSm = `${btnBase} h-7 px-2.5 border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]`;
const btnGhostSm = `${btnBase} h-7 px-2 text-ink-secondary hover:bg-surface-2 hover:text-ink-primary`;
const btnIcon = `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-2 hover:text-ink-primary active:scale-[0.98] ${focusRing}`;

type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-line-subtle bg-surface-2 text-ink-secondary',
  info: 'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
  success: 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
  warning: 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
  danger: 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]',
};

const BANNER_CLASSES: Record<Exclude<BadgeTone, 'neutral' | 'success'>, string> = {
  info: 'border-[var(--status-info-border)] border-l-[var(--status-info-fg)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
  warning:
    'border-[var(--status-warning-border)] border-l-[var(--status-warning-fg)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
  danger:
    'border-[var(--status-danger-border)] border-l-[var(--status-danger-fg)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]',
};

/** Ánh xạ 9 vai trò ngữ pháp từ `prompt.ts` sang 4 nhóm token màu chuẩn của DESIGN.md 3.2. */
function chunkToneClass(role: ChunkRole): string {
  switch (role) {
    case 'Chủ đề':
    case 'Chủ ngữ':
      return 'bg-[var(--chunk-topic-bg)] text-[var(--chunk-topic-fg)]';
    case 'Vị ngữ':
      return 'bg-[var(--chunk-predicate-bg)] text-[var(--chunk-predicate-fg)]';
    case 'Liên kết':
      return 'bg-[var(--chunk-particle-bg)] text-[var(--chunk-particle-fg)]';
    case 'Tân ngữ':
    case 'Bổ ngữ':
    case 'Trạng ngữ':
    case 'Định ngữ':
      return 'bg-[var(--chunk-modifier-bg)] text-[var(--chunk-modifier-fg)]';
    case 'Khác':
      return 'bg-surface-2 text-ink-secondary';
  }
}

function headerBadge(state: SidePanelState, config: AIConfig): { label: string; tone: BadgeTone } {
  switch (state.status) {
    case 'idle':
      return { label: 'Sẵn sàng', tone: 'neutral' };
    case 'consent':
      return { label: 'Xác nhận', tone: 'warning' };
    case 'loading':
      return { label: 'Đang phân tích', tone: 'info' };
    case 'aborted':
      return { label: 'Đã hủy', tone: 'info' };
    case 'done':
      if (state.outcome.kind === 'raw') return { label: 'Văn bản thô', tone: 'warning' };
      if (state.outcome.cached) return { label: 'Từ cache', tone: 'success' };
      return { label: providerBadgeLabel(config, state.outcome.model), tone: 'info' };
    case 'error':
      if (state.errorCode === 'ABORTED') return { label: 'Đã hủy', tone: 'info' };
      if (
        state.errorCode === 'NO_API_KEY' ||
        state.errorCode === 'RATE_LIMITED' ||
        state.errorCode === 'TEXT_TOO_LONG' ||
        state.errorCode === 'BAD_AI_OUTPUT'
      ) {
        return { label: state.errorCode, tone: 'warning' };
      }
      return { label: state.errorCode, tone: 'danger' };
  }
}

interface ErrorPresentation {
  tone: Exclude<BadgeTone, 'neutral' | 'success'>;
  title: string;
  hint?: string;
  primaryAction: 'settings' | 'retry';
  showSecondarySettings: boolean;
}

function describeError(errorCode: ErrorCode, config: AIConfig): ErrorPresentation {
  switch (errorCode) {
    case 'NO_API_KEY':
      return {
        tone: 'warning',
        title: 'Chưa cấu hình khóa API',
        hint: 'Nhập khóa miễn phí (Gemini, Groq, OpenRouter) hoặc chuyển sang Ollama cục bộ trong Cài đặt.',
        primaryAction: 'settings',
        showSecondarySettings: false,
      };
    case 'RATE_LIMITED':
      return {
        tone: 'warning',
        title: 'Nguồn AI đang tạm hết hạn mức (429)',
        hint: 'Chờ ít phút rồi thử lại, hoặc chọn model khác (như Gemini Flash-Lite / Groq / Ollama) trong Cài đặt.',
        primaryAction: 'retry',
        showSecondarySettings: true,
      };
    case 'NETWORK':
      return {
        tone: 'danger',
        title: 'Không kết nối được tới dịch vụ AI',
        hint:
          config.provider === 'ollama'
            ? 'Kiểm tra Ollama đang chạy và đã bật biến môi trường OLLAMA_ORIGINS.'
            : 'Kiểm tra kết nối mạng, tên model hoặc thử đổi sang Ollama cục bộ trong Cài đặt.',
        primaryAction: 'retry',
        showSecondarySettings: true,
      };
    case 'BAD_AI_OUTPUT':
      return {
        tone: 'warning',
        title: 'AI không trả kết quả hoàn chỉnh',
        hint: 'Thử phân tích lại hoặc chọn model khác ổn định hơn.',
        primaryAction: 'retry',
        showSecondarySettings: true,
      };
    case 'TEXT_TOO_LONG':
      return {
        tone: 'warning',
        title: 'Đoạn chọn vượt quá 500 ký tự',
        hint: 'Hãy chọn một câu ngắn hơn rồi bấm Phân tích ngữ pháp lại.',
        primaryAction: 'retry',
        showSecondarySettings: false,
      };
    case 'ABORTED':
      return {
        tone: 'info',
        title: 'Đã hủy yêu cầu phân tích',
        primaryAction: 'retry',
        showSecondarySettings: false,
      };
    default:
      return {
        tone: 'danger',
        title: 'Không phân tích được câu này',
        primaryAction: 'retry',
        showSecondarySettings: true,
      };
  }
}

function isPhraseInput(sentence: string, chunkCount?: number): boolean {
  const trimmed = sentence.trim();
  if (chunkCount !== undefined && chunkCount <= 1 && [...trimmed].length <= 14) return true;
  return [...trimmed].length <= 10 && !/[。！？!?、]/.test(trimmed);
}

function SpeakerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="13"
      height="13"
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

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function SectionHeading({ children, count }: { children: string; count?: number }) {
  return (
    <div className="flex items-center justify-between gap-2 min-w-0">
      <h2 className="m-0 text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted">
        {children}
      </h2>
      {typeof count === 'number' && count > 0 && (
        <span className="shrink-0 font-[family-name:var(--font-mono)] text-[11px] tabular-nums text-ink-muted">
          {count}
        </span>
      )}
    </div>
  );
}

function SentenceBox({
  label = 'Câu gốc',
  scopeLabel,
  sentence,
  sentenceReading,
  sentenceRomaji,
  showRomaji,
  hasJaVoice,
  onSpeak,
  action,
}: {
  label?: string;
  scopeLabel?: string;
  sentence: string;
  sentenceReading?: string;
  sentenceRomaji?: string;
  showRomaji?: boolean;
  hasJaVoice: boolean;
  onSpeak: (text: string) => void;
  action?: React.ReactNode;
}) {
  const showReading = Boolean(sentenceReading && sentenceReading !== sentence.trim());
  const showRoma = Boolean(showRomaji && sentenceRomaji);

  return (
    <section className="min-w-0 rounded-md border border-line-subtle bg-surface-2 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <SectionHeading>{label}</SectionHeading>
          {scopeLabel && (
            <span className="rounded border border-line-subtle bg-surface-1 px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
              {scopeLabel}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {hasJaVoice && (
            <button
              type="button"
              className={btnIcon}
              title="Phát âm câu gốc"
              aria-label="Phát âm câu gốc"
              onClick={() => onSpeak(sentence)}
            >
              <SpeakerIcon />
            </button>
          )}
        </div>
      </div>

      <p
        lang="ja"
        className="m-0 font-[family-name:var(--font-ja)] text-base font-medium leading-[1.7] text-ink-primary [overflow-wrap:anywhere]"
      >
        {sentence}
      </p>

      {(showReading || showRoma) && (
        <div className="flex flex-col gap-1 border-t border-line-subtle pt-2 min-w-0">
          {showReading && (
            <p
              lang="ja"
              className="m-0 font-[family-name:var(--font-ja)] text-[13px] leading-[1.6] text-[var(--accent-primary)] [overflow-wrap:anywhere]"
            >
              {sentenceReading}
            </p>
          )}
          {showRoma && (
            <p className="m-0 text-xs leading-[1.55] text-ink-secondary [overflow-wrap:anywhere]">
              {sentenceRomaji}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function VocabularySection({
  items,
  sentence,
  showRomaji,
  hasJaVoice,
  savedVocabKeys,
  onSpeak,
  onSaveVocab,
  isOfflinePreview,
}: {
  items: readonly StudyVocabItem[];
  sentence: string;
  showRomaji: boolean;
  hasJaVoice: boolean;
  savedVocabKeys?: ReadonlySet<string>;
  onSpeak: (text: string) => void;
  onSaveVocab?: (payload: SaveWordPayload) => void;
  isOfflinePreview?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <section className="min-w-0 flex flex-col gap-2.5 pt-3.5 border-t border-line-subtle">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <SectionHeading count={items.length}>Giải thích từ vựng</SectionHeading>
        {isOfflinePreview && (
          <span className="shrink-0 rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
            Từ điển offline
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2 min-w-0">
        {items.map((item, idx) => {
          const termKey = `${item.baseForm}|${item.reading}`;
          const isSaved = savedVocabKeys?.has(termKey) ?? false;
          const showBase = item.baseForm && item.baseForm !== item.surface;

          return (
            <article
              key={`${idx}-${item.surface}-${item.reading}`}
              className="min-w-0 rounded-md border border-line-subtle bg-surface-1 p-2.5 flex flex-col gap-1"
            >
              <div className="flex items-start justify-between gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                  <span
                    lang="ja"
                    className="font-[family-name:var(--font-ja)] text-sm font-semibold text-ink-primary [overflow-wrap:anywhere]"
                  >
                    {item.surface}
                  </span>
                  {showBase && (
                    <span
                      lang="ja"
                      className="font-[family-name:var(--font-ja)] text-xs text-ink-secondary [overflow-wrap:anywhere]"
                      title="Dạng nguyên mẫu từ điển"
                    >
                      → {item.baseForm}
                    </span>
                  )}
                  {item.reading && item.reading !== item.surface && (
                    <span
                      lang="ja"
                      className="font-[family-name:var(--font-ja)] text-xs text-ink-secondary [overflow-wrap:anywhere]"
                    >
                      ({item.reading})
                    </span>
                  )}
                  {item.hanViet && (
                    <span className="rounded border border-[var(--seal-border)] bg-[var(--seal-subtle)] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.04em] uppercase text-[var(--seal-fg)]">
                      {item.hanViet}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  {hasJaVoice && (
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-secondary hover:bg-surface-2 hover:text-ink-primary"
                      title={`Phát âm ${item.surface}`}
                      aria-label={`Phát âm từ ${item.surface}`}
                      onClick={() => onSpeak(item.reading || item.surface)}
                    >
                      <SpeakerIcon />
                    </button>
                  )}
                  {onSaveVocab && (
                    <button
                      type="button"
                      aria-label={isSaved ? `Đã lưu ${item.baseForm}` : `Lưu từ ${item.baseForm}`}
                      title={isSaved ? 'Đã lưu vào sổ từ' : 'Lưu vào sổ từ Anki'}
                      onClick={() =>
                        onSaveVocab({
                          term: item.baseForm || item.surface,
                          reading: item.reading,
                          meaning: item.hanViet ? `[${item.hanViet}] ${item.meaning}` : item.meaning,
                          sentence,
                          url: '',
                        })
                      }
                      className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors ${
                        isSaved
                          ? 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                          : 'text-ink-secondary hover:bg-surface-2 hover:text-ink-primary'
                      }`}
                    >
                      <BookmarkIcon filled={isSaved} />
                    </button>
                  )}
                </div>
              </div>

              {(showRomaji && item.romaji) || item.pos ? (
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted min-w-0">
                  {showRomaji && item.romaji && <span>{item.romaji}</span>}
                  {showRomaji && item.romaji && item.pos && <span aria-hidden="true">·</span>}
                  {item.pos && <span className="[overflow-wrap:anywhere]">{item.pos}</span>}
                </div>
              ) : null}

              <p className="m-0 text-[13px] leading-[1.45] text-ink-primary [overflow-wrap:anywhere]">
                {item.meaning}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function KanjiGridSection({
  kanjiList,
  selectedLiteral,
  onSelectLiteral,
}: {
  kanjiList: readonly KanjiRecord[];
  selectedLiteral: string | null;
  onSelectLiteral: (literal: string | null) => void;
}) {
  if (kanjiList.length === 0) return null;

  const activeRecord = selectedLiteral ? kanjiList.find((k) => k.literal === selectedLiteral) ?? null : null;

  return (
    <section className="min-w-0 flex flex-col gap-2.5 pt-3.5 border-t border-line-subtle">
      <SectionHeading count={kanjiList.length}>Chi tiết Chữ Hán</SectionHeading>

      <div className="grid grid-cols-2 gap-1.5 min-w-0">
        {kanjiList.map((kanji) => {
          const isSelected = activeRecord?.literal === kanji.literal;
          const hv = primaryHanViet(kanji.literal, kanji.hanViet);
          const meaning = kanji.meaningsVi?.slice(0, 2).join(', ') || kanji.meaningsEn.slice(0, 2).join(', ');
          const readings = [...kanji.on.slice(0, 2), ...kanji.kun.slice(0, 2)].join('・');

          return (
            <button
              key={kanji.literal}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Xem chi tiết chữ Hán ${kanji.literal}`}
              onClick={() => onSelectLiteral(isSelected ? null : kanji.literal)}
              className={`min-w-0 flex items-start gap-2 rounded-md border p-2 text-left transition-colors ${focusRing} ${
                isSelected
                  ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)]'
                  : 'border-line-subtle bg-surface-1 hover:border-line-default hover:bg-surface-2'
              }`}
            >
              <span
                lang="ja"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-line-subtle bg-canvas font-[family-name:var(--font-ja-serif)] text-base font-medium text-ink-primary"
              >
                {kanji.literal}
              </span>
              <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                <span className="min-w-0 text-xs leading-[1.3] text-ink-primary line-clamp-2 [overflow-wrap:anywhere]">
                  {hv && <strong className="font-bold text-[var(--seal-fg)]">{hv}</strong>}
                  {hv && meaning && <span className="text-ink-muted"> — </span>}
                  {meaning && <span>{meaning}</span>}
                </span>
                {readings && (
                  <span
                    lang="ja"
                    className="min-w-0 truncate font-[family-name:var(--font-ja)] text-[11px] text-ink-secondary"
                  >
                    {readings}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {activeRecord && <ExpandedKanjiCard record={activeRecord} onClose={() => onSelectLiteral(null)} />}
    </section>
  );
}

function ExpandedKanjiCard({ record, onClose }: { record: KanjiRecord; onClose: () => void }) {
  const gradeLabel = formatKanjiGrade(record.grade);
  const radicalGlyph = kangxiRadicalGlyph(record.radical);
  const components = visibleComponents(record.literal, record.components);
  const meaningVi = record.meaningsVi?.join(', ');
  const meaningEn = record.meaningsEn.join(', ');

  return (
    <div className="min-w-0 rounded-md border border-[var(--accent-border)] bg-surface-1 p-3 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            lang="ja"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-line-default bg-canvas font-[family-name:var(--font-ja-serif)] text-[30px] leading-none text-ink-primary"
          >
            {record.literal}
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            {record.hanViet.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {record.hanViet.map((hv) => (
                  <span
                    key={hv}
                    className="rounded border border-[var(--seal-border)] bg-[var(--seal-subtle)] px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--seal-fg)]"
                  >
                    {hv}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary tabular-nums">
              {record.strokes > 0 && (
                <span>
                  <strong className="text-ink-primary">{record.strokes}</strong> nét
                </span>
              )}
              {record.strokes > 0 && gradeLabel && <span aria-hidden="true">·</span>}
              {gradeLabel && <span>{gradeLabel}</span>}
              {radicalGlyph && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Bộ <strong lang="ja">{radicalGlyph}</strong> (#{record.radical})
                  </span>
                </>
              )}
            </div>
            {components.length > 0 && (
              <div className="text-xs text-ink-secondary [overflow-wrap:anywhere]">
                Thành phần: <span lang="ja">{components.join(', ')}</span>
              </div>
            )}
          </div>
        </div>
        <button type="button" className={btnGhostSm} onClick={onClose} aria-label="Thu gọn chi tiết chữ Hán">
          Đóng
        </button>
      </div>

      <div className="flex flex-col gap-1 border-t border-line-subtle pt-2 text-xs min-w-0">
        {record.on.length > 0 && (
          <div className="grid grid-cols-[38px_minmax(0,1fr)] gap-1.5">
            <span className="font-semibold text-ink-muted">ON</span>
            <span lang="ja" className="text-ink-primary [overflow-wrap:anywhere]">
              {record.on.join('、')}
            </span>
          </div>
        )}
        {record.kun.length > 0 && (
          <div className="grid grid-cols-[38px_minmax(0,1fr)] gap-1.5">
            <span className="font-semibold text-ink-muted">KUN</span>
            <span lang="ja" className="text-ink-primary [overflow-wrap:anywhere]">
              {record.kun.join('、')}
            </span>
          </div>
        )}
        {(meaningVi || meaningEn) && (
          <div className="grid grid-cols-[38px_minmax(0,1fr)] gap-1.5">
            <span className="font-semibold text-ink-muted">Nghĩa</span>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <span className="text-ink-primary">{meaningVi || meaningEn}</span>
              {meaningVi && meaningEn && (
                <div className="text-[11px] text-ink-muted mt-0.5">EN: {meaningEn}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {record.compounds.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line-subtle pt-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
            Từ ghép thông dụng
          </span>
          <div className="flex flex-wrap gap-1.5">
            {record.compounds.slice(0, 6).map((c) => (
              <span
                key={c.id}
                lang="ja"
                className="rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 font-[family-name:var(--font-ja)] text-xs text-ink-primary"
              >
                {c.word}
                {c.reading ? ` (${c.reading})` : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StructuredResult({
  result,
  sentence,
  filter,
  showRomaji,
  hasJaVoice,
  sentenceKanji,
  offlineVocab,
  savedVocabKeys,
  selectedKanji,
  onSelectKanji,
  onSpeak,
  onSaveVocab,
}: {
  result: GrammarResult;
  sentence: string;
  filter: StudySectionFilter;
  showRomaji: boolean;
  hasJaVoice: boolean;
  sentenceKanji: readonly KanjiRecord[];
  offlineVocab: readonly StudyVocabItem[];
  savedVocabKeys?: ReadonlySet<string>;
  selectedKanji: string | null;
  onSelectKanji: (literal: string | null) => void;
  onSpeak: (text: string) => void;
  onSaveVocab?: (payload: SaveWordPayload) => void;
}) {
  const kanjiMap = new Map(sentenceKanji.map((k) => [k.literal, k]));
  const vocabItems = mergeStudyVocabulary(result.vocabulary, offlineVocab, kanjiMap);
  const showTranslationAndChunks = filter === 'all' || filter === 'grammar';
  const showVocabAndKanji = filter === 'all' || filter === 'vocab';
  const showGrammar = filter === 'all' || filter === 'grammar';

  return (
    <>
      {showTranslationAndChunks && (
        <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <SectionHeading>Bản dịch</SectionHeading>
            <span className="rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
              Theo ngữ cảnh bài đọc
            </span>
          </div>
          <p className="m-0 rounded-r-md border-l-[3px] border-l-accent bg-surface-1 py-2 pr-2.5 pl-2.5 text-sm font-medium leading-[1.55] text-ink-primary [overflow-wrap:anywhere]">
            {result.natural}
          </p>
          <p className="m-0 text-[13px] leading-[1.5] text-ink-secondary [overflow-wrap:anywhere]">
            <span className="font-semibold text-ink-primary">Dịch sát: </span>
            {result.literal}
          </p>
        </section>
      )}

      {(filter === 'all' || filter === 'vocab' || filter === 'grammar') && (
        <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
          <SectionHeading>Tách cụm từ</SectionHeading>
          <div className="flex flex-wrap gap-1.5 min-w-0">
            {result.chunks.map((chunk, index) => {
              // Furigana chỉ bật khi cụm chứa chữ Hán và reading khác rỗng.
              const showFurigana = containsKanji(chunk.text) && chunk.reading.trim().length > 0;
              return (
                <div
                  key={`${index}-${chunk.text}`}
                  onClick={hasJaVoice ? () => onSpeak(chunk.reading || chunk.text) : undefined}
                  title={hasJaVoice ? `Bấm để nghe phát âm: ${chunk.text}` : undefined}
                  className={`inline-flex max-w-full min-w-0 flex-col justify-end gap-0.5 rounded px-2 py-1.5 ${
                    hasJaVoice ? 'cursor-pointer hover:opacity-90' : ''
                  } ${chunkToneClass(chunk.role)}`}
                >
                  <span className="jh-chunk-jp font-[family-name:var(--font-ja)] text-sm font-semibold leading-[1.4] [overflow-wrap:anywhere]">
                    {showFurigana ? (
                      <ruby lang="ja">
                        {chunk.text}
                        <rt>{chunk.reading}</rt>
                      </ruby>
                    ) : (
                      <span lang="ja">{chunk.text}</span>
                    )}
                  </span>
                  <span className="text-[11px] leading-[1.25] opacity-90 [overflow-wrap:anywhere]">
                    {chunk.role}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showVocabAndKanji && (
        <>
          <VocabularySection
            items={vocabItems}
            sentence={sentence}
            showRomaji={showRomaji}
            hasJaVoice={hasJaVoice}
            savedVocabKeys={savedVocabKeys}
            onSpeak={onSpeak}
            onSaveVocab={onSaveVocab}
          />
          <KanjiGridSection
            kanjiList={sentenceKanji}
            selectedLiteral={selectedKanji}
            onSelectLiteral={onSelectKanji}
          />
        </>
      )}

      {showGrammar && (
        <>
          <section className="min-w-0 flex flex-col gap-2.5 pt-3.5 border-t border-line-subtle">
            <SectionHeading count={result.patterns.length}>Mẫu ngữ pháp</SectionHeading>
            {result.patterns.length === 0 ? (
              <p className="m-0 text-[13px] text-ink-muted">Câu đơn giản, không có mẫu ngữ pháp đặc biệt.</p>
            ) : (
              <div className="flex flex-col gap-2 min-w-0">
                {result.patterns.map((item, index) => (
                  <article
                    key={`${index}-${item.pattern}`}
                    className="flex min-w-0 flex-col gap-1.5 rounded-md border border-line-subtle bg-surface-1 p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                      <span
                        lang="ja"
                        className="min-w-0 rounded border border-[var(--seal-border)] bg-[var(--seal-subtle)] px-2 py-0.5 font-[family-name:var(--font-ja)] text-[13px] font-semibold text-[var(--seal-fg)] [overflow-wrap:anywhere]"
                      >
                        {item.pattern}
                      </span>
                      {item.jlpt && (
                        <span className="shrink-0 rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                          {item.jlpt} · tham khảo
                        </span>
                      )}
                    </div>

                    <p className="m-0 text-[13px] font-semibold leading-[1.45] text-ink-primary [overflow-wrap:anywhere]">
                      {item.meaning}
                    </p>

                    {item.formation && (
                      <div className="min-w-0 rounded bg-surface-2 px-2 py-1 text-xs leading-[1.45] text-ink-primary [overflow-wrap:anywhere]">
                        <span className="font-semibold text-ink-secondary">Cách ghép: </span>
                        <span>{item.formation}</span>
                      </div>
                    )}

                    <p className="m-0 text-xs leading-[1.55] text-ink-secondary [overflow-wrap:anywhere]">
                      {item.explanation}
                    </p>

                    {item.example && (
                      <p className="m-0 border-l-2 border-line-default pl-2 text-xs leading-[1.5] text-ink-secondary [overflow-wrap:anywhere]">
                        <span className="font-semibold text-ink-primary">Ví dụ: </span>
                        {item.example}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
            <SectionHeading count={result.particles.length}>Trợ từ</SectionHeading>
            {result.particles.length === 0 ? (
              <p className="m-0 text-[13px] text-ink-muted">Không có trợ từ nổi bật trong câu này.</p>
            ) : (
              <div className="flex flex-col min-w-0">
                {result.particles.map((item, index) => (
                  <div
                    key={`${index}-${item.particle}`}
                    className="grid grid-cols-[minmax(36px,auto)_minmax(0,1fr)] items-baseline gap-2 border-b border-line-subtle py-1.5 first:pt-0 last:border-b-0 last:pb-0"
                  >
                    <span
                      lang="ja"
                      className="inline-flex justify-center rounded bg-[var(--chunk-particle-bg)] px-1.5 py-0.5 font-[family-name:var(--font-ja)] text-[13px] font-semibold text-[var(--chunk-particle-fg)]"
                    >
                      {item.particle}
                    </span>
                    <span className="min-w-0 text-[13px] leading-[1.5] text-ink-primary [overflow-wrap:anywhere]">
                      {item.function}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
            <SectionHeading>Sắc thái</SectionHeading>
            <p className="m-0 text-[13px] leading-[1.55] text-ink-secondary [overflow-wrap:anywhere]">
              {result.nuance}
            </p>
          </section>
        </>
      )}
    </>
  );
}

export function SidePanelView({
  state,
  config,
  hasJaVoice,
  sentenceKanji = [],
  offlineVocab = [],
  savedVocabKeys,
  onSpeak,
  onSaveVocab,
  onAcceptPrivacy,
  onCancel,
  onRetry,
  onReanalyze,
  onDismissAborted,
  onOpenSettings,
  historyCount = 0,
  onOpenHistory,
}: SidePanelViewProps) {
  const [filter, setFilter] = useState<StudySectionFilter>('all');
  const [showRomaji, setShowRomaji] = useState(true);
  const [selectedKanji, setSelectedKanji] = useState<string | null>(null);

  const badge = headerBadge(state, config);
  const canReanalyze =
    state.status === 'done' && (state.outcome.kind === 'raw' || state.outcome.cached);

  const activeSentence = state.status !== 'idle' ? state.sentence : '';
  const structured =
    state.status === 'done' && state.outcome.kind === 'structured' ? state.outcome.result : null;
  const sentenceReading = structured
    ? buildSentenceReading(structured.chunks)
    : offlineVocab.length > 0
      ? offlineVocab.map((v) => v.reading).join(' ')
      : '';
  const sentenceRomaji = structured
    ? buildSentenceRomaji(structured.chunks)
    : sentenceReading
      ? kanaToRomaji(sentenceReading)
      : '';
  const scopeLabel = activeSentence
    ? isPhraseInput(activeSentence, structured?.chunks.length)
      ? 'Từ / Cụm'
      : 'Cả câu'
    : undefined;

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-hidden bg-canvas font-sans text-ink-primary">
      <header className="sticky top-0 z-10 flex flex-col border-b border-line-subtle bg-surface-1">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="m-0 truncate text-sm font-bold text-ink-primary">Phân tích ngữ pháp</h1>
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-tight ${BADGE_CLASSES[badge.tone]}`}
            >
              {badge.label}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canReanalyze && (
              <button
                type="button"
                className={btnIcon}
                title="Phân tích lại từ AI"
                aria-label="Phân tích lại"
                onClick={onReanalyze}
              >
                <RefreshIcon />
              </button>
            )}
            {onOpenHistory && (
              <button
                type="button"
                className={`${btnIcon} relative`}
                title="Lịch sử câu đã phân tích"
                aria-label={`Lịch sử (${historyCount} câu)`}
                onClick={onOpenHistory}
              >
                <HistoryIcon />
                {historyCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-accent-fg tabular-nums">
                    {historyCount > 99 ? '99+' : historyCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              className={btnIcon}
              title="Mở Cài đặt AI"
              aria-label="Mở Cài đặt"
              onClick={onOpenSettings}
            >
              <GearIcon />
            </button>
          </div>
        </div>

        {structured && (
          <div className="flex items-center justify-between gap-1.5 border-t border-line-subtle bg-surface-2 px-3 py-1.5 min-w-0">
            <div className="inline-flex min-w-0 rounded-md border border-line-subtle bg-surface-1 p-0.5" role="tablist" aria-label="Chế độ xem học tập">
              {(
                [
                  ['all', 'Tất cả'],
                  ['vocab', 'Từ & Hán'],
                  ['grammar', 'Ngữ pháp'],
                ] as const
              ).map(([id, label]) => {
                const active = filter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${focusRing} ${
                      active ? 'bg-accent text-accent-fg' : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={showRomaji}
              onClick={() => setShowRomaji((prev) => !prev)}
              className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${focusRing} ${
                showRomaji
                  ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-subtle-fg)]'
                  : 'border-line-subtle bg-surface-1 text-ink-muted hover:text-ink-primary'
              }`}
              title="Bật hoặc tắt dòng phiên âm Romaji"
            >
              Romaji
            </button>
          </div>
        )}
      </header>

      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4" aria-live="polite">
        {state.status === 'idle' && (
          <div className="my-auto flex flex-col items-center gap-3 py-8 text-center">
            <div
              lang="ja"
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-line-subtle bg-surface-2 font-[family-name:var(--font-ja-serif)] text-2xl text-ink-secondary"
            >
              文
            </div>
            <h2 className="m-0 text-[15px] font-semibold text-ink-primary">
              Chọn một câu tiếng Nhật để phân tích
            </h2>
            <ol className="m-0 flex max-w-[34ch] list-decimal flex-col gap-1 pl-5 text-left text-[13px] leading-[1.5] text-ink-secondary">
              <li>
                Trỏ chuột tra từ rồi bấm <strong className="font-semibold text-ink-primary">Học cả câu ↗</strong>, hoặc bôi đen một câu tiếng Nhật (tối đa 500 ký tự).
              </li>
              <li>
                Xem trọn bộ <strong className="font-semibold text-ink-primary">Hiragana · Romaji · Từ vựng Hán–Việt · Chữ Hán · Ngữ pháp chi tiết</strong>.
              </li>
            </ol>
            <p className="m-0 max-w-[34ch] text-xs leading-[1.45] text-ink-muted">
              Câu đã phân tích sẽ được lưu cache để mở lại tức thì không tốn lượt AI.
            </p>
            {onOpenHistory && historyCount > 0 && (
              <button type="button" className={btnSecondarySm} onClick={onOpenHistory}>
                Xem {historyCount} câu đã phân tích gần đây
              </button>
            )}
          </div>
        )}

        {state.status === 'consent' && (
          <>
            <div
              role="region"
              aria-label="Xác nhận quyền riêng tư"
              className={`min-w-0 rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] flex flex-col gap-2 ${BANNER_CLASSES.warning}`}
            >
              <p className="m-0 font-semibold">Xác nhận gửi dữ liệu lần đầu</p>
              <p className="m-0 [overflow-wrap:anywhere]">
                Câu tiếng Nhật bạn chọn sẽ được gửi tới{' '}
                <strong className="font-semibold">
                  {privacyDestination(config)} ({config.model})
                </strong>{' '}
                để phân tích ngữ pháp.
              </p>
              <p className="m-0 text-xs opacity-90">
                Lưu ý: Gói miễn phí của nhà cung cấp AI có thể dùng nội dung gửi lên để cải thiện mô hình. Tránh gửi thông tin cá nhân hoặc tài liệu mật.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className={btnPrimarySm} onClick={onAcceptPrivacy}>
                  Đồng ý &amp; Tiếp tục
                </button>
                <button type="button" className={btnSecondarySm} onClick={onOpenSettings}>
                  Đổi sang Ollama cục bộ
                </button>
              </div>
            </div>
            <SentenceBox
              label="Câu sắp gửi"
              scopeLabel={scopeLabel}
              sentence={state.sentence}
              sentenceReading={sentenceReading}
              sentenceRomaji={sentenceRomaji}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
            />
            <VocabularySection
              items={offlineVocab}
              sentence={state.sentence}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              isOfflinePreview
            />
            <KanjiGridSection
              kanjiList={sentenceKanji}
              selectedLiteral={selectedKanji}
              onSelectLiteral={setSelectedKanji}
            />
          </>
        )}

        {state.status === 'loading' && (
          <>
            <SentenceBox
              scopeLabel={scopeLabel}
              sentence={state.sentence}
              sentenceReading={sentenceReading}
              sentenceRomaji={sentenceRomaji}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
              action={
                <button type="button" className={btnDangerSm} onClick={onCancel}>
                  Hủy yêu cầu
                </button>
              }
            />
            <div className="flex min-w-0 flex-col gap-4" role="status" aria-label="Đang phân tích ngữ pháp">
              <div className="flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
                <div className="jh-skeleton h-3 w-20 rounded" />
                <div className="jh-skeleton h-4 w-full rounded" />
                <div className="jh-skeleton h-3.5 w-4/5 rounded" />
              </div>
              <div className="flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
                <div className="jh-skeleton h-3 w-24 rounded" />
                <div className="flex flex-wrap gap-1.5">
                  <div className="jh-skeleton h-10 w-20 rounded" />
                  <div className="jh-skeleton h-10 w-16 rounded" />
                  <div className="jh-skeleton h-10 w-24 rounded" />
                  <div className="jh-skeleton h-10 w-28 rounded" />
                </div>
              </div>
            </div>
            <VocabularySection
              items={offlineVocab}
              sentence={state.sentence}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              isOfflinePreview
            />
            <KanjiGridSection
              kanjiList={sentenceKanji}
              selectedLiteral={selectedKanji}
              onSelectLiteral={setSelectedKanji}
            />
          </>
        )}

        {state.status === 'done' && state.outcome.kind === 'structured' && (
          <>
            <SentenceBox
              scopeLabel={scopeLabel}
              sentence={state.sentence}
              sentenceReading={sentenceReading}
              sentenceRomaji={sentenceRomaji}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
            />
            <StructuredResult
              result={state.outcome.result}
              sentence={state.sentence}
              filter={filter}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              sentenceKanji={sentenceKanji}
              offlineVocab={offlineVocab}
              savedVocabKeys={savedVocabKeys}
              selectedKanji={selectedKanji}
              onSelectKanji={setSelectedKanji}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
            />
          </>
        )}

        {state.status === 'done' && state.outcome.kind === 'raw' && (
          <>
            <SentenceBox
              scopeLabel={scopeLabel}
              sentence={state.sentence}
              sentenceReading={sentenceReading}
              sentenceRomaji={sentenceRomaji}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
            />
            <div
              role="alert"
              className={`min-w-0 rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] flex flex-col gap-2 ${BANNER_CLASSES.warning}`}
            >
              <p className="m-0 font-semibold">AI trả kết quả không đúng cấu trúc chuẩn</p>
              <p className="m-0 text-xs">
                Mã lỗi <span className="font-[family-name:var(--font-mono)]">BAD_AI_OUTPUT</span> (đã thử lại 1 lần). Đang hiển thị bản văn bản thô an toàn.
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button type="button" className={btnSecondarySm} onClick={onReanalyze}>
                  Thử phân tích lại
                </button>
                <button type="button" className={btnGhostSm} onClick={onOpenSettings}>
                  Đổi nguồn AI
                </button>
              </div>
            </div>
            <section className="min-w-0 flex flex-col gap-2">
              <SectionHeading>Đầu ra văn bản thô</SectionHeading>
              <pre className="m-0 min-w-0 rounded-md border border-line-subtle bg-surface-1 p-3 font-sans text-[13px] leading-[1.55] text-ink-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
                {state.outcome.text}
              </pre>
            </section>
            <VocabularySection
              items={offlineVocab}
              sentence={state.sentence}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              isOfflinePreview
            />
            <KanjiGridSection
              kanjiList={sentenceKanji}
              selectedLiteral={selectedKanji}
              onSelectLiteral={setSelectedKanji}
            />
          </>
        )}

        {state.status === 'aborted' && (
          <>
            <div
              role="status"
              className={`min-w-0 rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] flex flex-col gap-2 ${BANNER_CLASSES.info}`}
            >
              <p className="m-0 font-semibold">Đã hủy yêu cầu phân tích</p>
              <p className="m-0 text-xs">
                Mã lỗi <span className="font-[family-name:var(--font-mono)]">ABORTED</span>. Yêu cầu trước đã dừng sạch; bạn có thể phân tích lại hoặc chọn câu mới.
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button type="button" className={btnSecondarySm} onClick={onRetry}>
                  Phân tích lại
                </button>
                <button type="button" className={btnGhostSm} onClick={onDismissAborted}>
                  Đóng
                </button>
              </div>
            </div>
            <SentenceBox
              scopeLabel={scopeLabel}
              sentence={state.sentence}
              sentenceReading={sentenceReading}
              sentenceRomaji={sentenceRomaji}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
            />
            <VocabularySection
              items={offlineVocab}
              sentence={state.sentence}
              showRomaji={showRomaji}
              hasJaVoice={hasJaVoice}
              savedVocabKeys={savedVocabKeys}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              isOfflinePreview
            />
            <KanjiGridSection
              kanjiList={sentenceKanji}
              selectedLiteral={selectedKanji}
              onSelectLiteral={setSelectedKanji}
            />
          </>
        )}

        {state.status === 'error' &&
          (() => {
            const detail = describeError(state.errorCode, config);
            return (
              <>
                <div
                  role="alert"
                  className={`min-w-0 rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] flex flex-col gap-2 ${BANNER_CLASSES[detail.tone]}`}
                >
                  <p className="m-0 font-semibold">{detail.title}</p>
                  <p className="m-0 [overflow-wrap:anywhere]">{state.message}</p>
                  {detail.hint && <p className="m-0 text-xs opacity-90">{detail.hint}</p>}
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {detail.primaryAction === 'settings' ? (
                      <>
                        <button type="button" className={btnPrimarySm} onClick={onOpenSettings}>
                          Mở Cài đặt AI
                        </button>
                        <button type="button" className={btnSecondarySm} onClick={onRetry}>
                          Thử lại
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className={btnPrimarySm} onClick={onRetry}>
                          Thử lại
                        </button>
                        {detail.showSecondarySettings && (
                          <button type="button" className={btnSecondarySm} onClick={onOpenSettings}>
                            Đổi nguồn AI
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <SentenceBox
                  scopeLabel={scopeLabel}
                  sentence={state.sentence}
                  sentenceReading={sentenceReading}
                  sentenceRomaji={sentenceRomaji}
                  showRomaji={showRomaji}
                  hasJaVoice={hasJaVoice}
                  onSpeak={onSpeak}
                />
                <VocabularySection
                  items={offlineVocab}
                  sentence={state.sentence}
                  showRomaji={showRomaji}
                  hasJaVoice={hasJaVoice}
                  savedVocabKeys={savedVocabKeys}
                  onSpeak={onSpeak}
                  onSaveVocab={onSaveVocab}
                  isOfflinePreview
                />
                <KanjiGridSection
                  kanjiList={sentenceKanji}
                  selectedLiteral={selectedKanji}
                  onSelectLiteral={setSelectedKanji}
                />
              </>
            );
          })()}
      </main>

      <footer className="mt-auto shrink-0 border-t border-line-subtle bg-surface-1 px-4 py-2.5 text-[11px] leading-[1.45] text-ink-muted">
        Phân tích do AI tạo và có thể sai sót. Hãy đối chiếu với ngữ cảnh thực tế.
      </footer>
    </div>
  );
}
