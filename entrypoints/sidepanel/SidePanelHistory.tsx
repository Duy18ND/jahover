import { useState } from 'react';
import { filterGrammarHistory, type GrammarHistoryItem } from '../../core/grammar/cache.ts';

export interface SidePanelHistoryProps {
  items: readonly GrammarHistoryItem[];
  onBack: () => void;
  onOpen: (item: GrammarHistoryItem) => void;
  onDelete: (hash: string) => void;
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]';
const btnIcon = `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-2 hover:text-ink-primary active:scale-[0.98] ${focusRing}`;

function formatWhen(timestamp: number): string {
  return new Date(timestamp).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Màn Lịch sử câu đã phân tích (đọc từ `grammar_cache`, mở lại không gọi AI). */
export function SidePanelHistory({ items, onBack, onOpen, onDelete }: SidePanelHistoryProps) {
  const [query, setQuery] = useState('');
  const visible = filterGrammarHistory(items, query);

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-hidden bg-canvas font-sans text-ink-primary">
      <header className="sticky top-0 z-10 flex flex-col gap-2 border-b border-line-subtle bg-surface-1 px-3 pb-2">
        <div className="flex h-12 items-center gap-2">
          <button type="button" className={btnIcon} aria-label="Quay lại kết quả" title="Quay lại" onClick={onBack}>
            <span aria-hidden="true">←</span>
          </button>
          <h1 className="m-0 truncate text-sm font-bold text-ink-primary">Lịch sử câu đã phân tích</h1>
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm theo câu hoặc bản dịch…"
          aria-label="Tìm trong lịch sử"
          className={`h-8 w-full rounded-md border border-line-default bg-surface-1 px-2 text-xs text-ink-primary placeholder:text-ink-muted ${focusRing}`}
        />
      </header>

      <main className="flex min-w-0 flex-1 flex-col gap-2 p-3" aria-live="polite">
        {items.length === 0 && (
          <p className="m-0 py-8 text-center text-[13px] leading-[1.5] text-ink-secondary">
            Chưa có câu nào. Bôi đen một câu tiếng Nhật rồi bấm Học cả câu để bắt đầu.
          </p>
        )}
        {items.length > 0 && visible.length === 0 && (
          <p className="m-0 py-8 text-center text-[13px] text-ink-secondary">Không có câu nào khớp “{query}”.</p>
        )}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {visible.map((item) => (
            <li
              key={item.hash}
              className="flex min-w-0 items-stretch rounded-md border border-line-subtle bg-surface-1"
            >
              <button
                type="button"
                onClick={() => onOpen(item)}
                className={`min-w-0 flex-1 rounded-md p-2.5 text-left transition-colors hover:bg-surface-2 ${focusRing}`}
              >
                <span
                  lang="ja"
                  className="block overflow-hidden text-[14px] leading-[1.5] text-ink-primary [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [overflow-wrap:anywhere]"
                >
                  {item.sentence}
                </span>
                <span className="mt-0.5 block truncate text-xs text-ink-secondary">{item.result.natural}</span>
                <span className="mt-1 block truncate text-[11px] text-ink-muted tabular-nums">
                  {formatWhen(item.lastUsed)} · {item.model}
                </span>
              </button>
              <button
                type="button"
                className={`${btnIcon} m-1 self-start`}
                aria-label={`Xóa câu: ${item.sentence.slice(0, 20)}`}
                title="Xóa khỏi lịch sử"
                onClick={() => onDelete(item.hash)}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
