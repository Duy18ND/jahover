import {
  privacyDestination,
  providerBadgeLabel,
  type AIConfig,
} from '../../core/aiConfig.ts';
import type { ChunkRole, GrammarResult } from '../../core/grammar/prompt.ts';
import { containsKanji } from '../../core/japanese/chars.ts';
import type { ErrorCode } from '../../core/messages.ts';
import type { SidePanelState } from './controller.ts';

export interface SidePanelViewProps {
  state: SidePanelState;
  config: AIConfig;
  hasJaVoice: boolean;
  onSpeak: (text: string) => void;
  onAcceptPrivacy: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onReanalyze: () => void;
  onDismissAborted: () => void;
  onOpenSettings: () => void;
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
        hint: 'Chờ ít phút rồi thử lại, hoặc đổi model / nhà cung cấp khác trong Cài đặt.',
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
            : 'Kiểm tra kết nối mạng hoặc thử đổi sang Ollama cục bộ trong Cài đặt.',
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

function SpeakerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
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

function GearIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="m-0 text-[11px] font-bold uppercase tracking-[0.05em] text-ink-muted">
      {children}
    </h2>
  );
}

function SentenceBox({
  label = 'Câu gốc',
  sentence,
  hasJaVoice,
  onSpeak,
  action,
}: {
  label?: string;
  sentence: string;
  hasJaVoice: boolean;
  onSpeak: (text: string) => void;
  action?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-md border border-line-subtle bg-surface-2 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <SectionHeading>{label}</SectionHeading>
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
        className="m-0 font-[family-name:var(--font-ja)] text-base leading-[1.7] text-ink-primary [overflow-wrap:anywhere]"
      >
        {sentence}
      </p>
    </section>
  );
}

function StructuredResult({ result }: { result: GrammarResult }) {
  return (
    <>
      <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
        <SectionHeading>Bản dịch</SectionHeading>
        <p className="m-0 border-l-[3px] border-l-accent pl-2.5 text-sm font-medium leading-[1.55] text-ink-primary [overflow-wrap:anywhere]">
          {result.natural}
        </p>
        <p className="m-0 text-[13px] leading-[1.5] text-ink-secondary [overflow-wrap:anywhere]">
          <span className="font-semibold text-ink-primary">Dịch sát: </span>
          {result.literal}
        </p>
      </section>

      <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
        <SectionHeading>Tách cụm từ</SectionHeading>
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {result.chunks.map((chunk, index) => {
            // Furigana chỉ bật khi cụm chứa chữ Hán và reading khác rỗng.
            const showFurigana = containsKanji(chunk.text) && chunk.reading.trim().length > 0;
            return (
              <div
                key={`${index}-${chunk.text}`}
                className={`inline-flex max-w-full min-w-0 flex-col justify-end gap-0.5 rounded px-2 py-1.5 ${chunkToneClass(chunk.role)}`}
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

      <section className="min-w-0 flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
        <SectionHeading>Trợ từ</SectionHeading>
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
        <SectionHeading>Mẫu ngữ pháp</SectionHeading>
        {result.patterns.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-muted">Câu đơn giản, không có mẫu ngữ pháp đặc biệt.</p>
        ) : (
          <div className="flex flex-col min-w-0">
            {result.patterns.map((item, index) => (
              <article
                key={`${index}-${item.pattern}`}
                className="flex min-w-0 flex-col gap-1 border-b border-line-subtle py-2 first:pt-0 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                  <span
                    lang="ja"
                    className="min-w-0 font-[family-name:var(--font-ja)] text-sm font-semibold text-ink-primary [overflow-wrap:anywhere]"
                  >
                    {item.pattern}
                  </span>
                  {item.jlpt && (
                    <span className="shrink-0 rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {item.jlpt} · tham khảo
                    </span>
                  )}
                </div>
                <p className="m-0 text-[13px] font-medium leading-[1.45] text-ink-primary [overflow-wrap:anywhere]">
                  {item.meaning}
                </p>
                <p className="m-0 text-xs leading-[1.5] text-ink-secondary [overflow-wrap:anywhere]">
                  {item.explanation}
                </p>
              </article>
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
  );
}

export function SidePanelView({
  state,
  config,
  hasJaVoice,
  onSpeak,
  onAcceptPrivacy,
  onCancel,
  onRetry,
  onReanalyze,
  onDismissAborted,
  onOpenSettings,
}: SidePanelViewProps) {
  const badge = headerBadge(state, config);
  const canReanalyze =
    state.status === 'done' && (state.outcome.kind === 'raw' || state.outcome.cached);

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-hidden bg-canvas font-sans text-ink-primary">
      <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line-subtle bg-surface-1 px-3">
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
              <li>Bôi đen một câu tiếng Nhật trên trang web (tối đa 500 ký tự).</li>
              <li>
                Bấm <strong className="font-semibold text-ink-primary">Phân tích ngữ pháp</strong> trên thanh nổi.
              </li>
            </ol>
            <p className="m-0 max-w-[34ch] text-xs leading-[1.45] text-ink-muted">
              Câu đã phân tích sẽ được lưu cache để mở lại tức thì không tốn lượt AI.
            </p>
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
              sentence={state.sentence}
              hasJaVoice={hasJaVoice}
              onSpeak={onSpeak}
            />
          </>
        )}

        {state.status === 'loading' && (
          <>
            <SentenceBox
              sentence={state.sentence}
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
              <div className="flex flex-col gap-2 pt-3.5 border-t border-line-subtle">
                <div className="jh-skeleton h-3 w-28 rounded" />
                <div className="jh-skeleton h-14 w-full rounded" />
              </div>
            </div>
          </>
        )}

        {state.status === 'done' && state.outcome.kind === 'structured' && (
          <>
            <SentenceBox sentence={state.sentence} hasJaVoice={hasJaVoice} onSpeak={onSpeak} />
            <StructuredResult result={state.outcome.result} />
          </>
        )}

        {state.status === 'done' && state.outcome.kind === 'raw' && (
          <>
            <SentenceBox sentence={state.sentence} hasJaVoice={hasJaVoice} onSpeak={onSpeak} />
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
            <SentenceBox sentence={state.sentence} hasJaVoice={hasJaVoice} onSpeak={onSpeak} />
          </>
        )}

        {state.status === 'error' && (() => {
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
              <SentenceBox sentence={state.sentence} hasJaVoice={hasJaVoice} onSpeak={onSpeak} />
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
