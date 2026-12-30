import { liveQuery } from 'dexie';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createDb, type SavedWord } from '../core/db/schema.ts';
import {
  BACKUP_MAX_BYTES,
  describeImport,
  exportNotebookJson,
  filterWords,
  formatSavedAt,
  importNotebookWords,
  parseNotebookBackup,
  toCsv,
} from '../core/notebook.ts';

const db = createDb();

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; words: SavedWord[] };

const btn =
  'inline-flex h-9 items-center justify-center rounded-md px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)] disabled:cursor-not-allowed disabled:opacity-50';
const btnSecondary = `${btn} border border-line-default bg-surface-1 text-ink-primary hover:bg-surface-2`;
const btnPrimary = `${btn} bg-accent text-accent-fg hover:bg-accent-hover`;
const btnDanger = `${btn} border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]`;
const btnGhost = `${btn} h-7 px-2.5 text-xs text-ink-secondary hover:bg-surface-2`;

export function NotebookPage() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<number[] | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Đồng bộ giao diện sáng/tối với Cài đặt.
  useEffect(() => {
    const apply = (raw: unknown) => {
      const theme = (raw as { theme?: string } | undefined)?.theme;
      if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
      else delete document.documentElement.dataset.theme;
    };
    void browser.storage.local.get('settings').then((stored) => apply(stored.settings)).catch(() => {});
    const onChanged = (changes: Record<string, { newValue?: unknown }>) => {
      if ('settings' in changes) apply(changes.settings?.newValue);
    };
    browser.storage.local.onChanged.addListener(onChanged);
    return () => browser.storage.local.onChanged.removeListener(onChanged);
  }, []);

  useEffect(() => {
    const subscription = liveQuery(() => db.saved_words.orderBy('createdAt').reverse().toArray()).subscribe({
      next: (words) => setLoad({ state: 'ready', words }),
      error: () => setLoad({ state: 'error' }),
    });
    return () => subscription.unsubscribe();
  }, []);

  // Phím / nhảy tới ô tìm kiếm, trừ khi đang gõ ở ô khác.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === '/' && !target.matches('input, textarea, select, [contenteditable]')) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingDelete && !dialog.open) dialog.showModal();
    if (!pendingDelete && dialog.open) dialog.close();
  }, [pendingDelete]);

  const words = load.state === 'ready' ? load.words : [];
  const visible = useMemo(() => filterWords(words, query), [words, query]);
  const allVisibleSelected = visible.length > 0 && visible.every((w) => selected.has(w.id));

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const w of visible) {
        if (allVisibleSelected) next.delete(w.id);
        else next.add(w.id);
      }
      return next;
    });

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    await db.saved_words.bulkDelete(pendingDelete);
    setSelected((prev) => new Set([...prev].filter((id) => !pendingDelete.includes(id))));
    setPendingDelete(null);
  };

  // Một mục xóa ngay; nhiều mục phải xác nhận (FR-20).
  const requestDelete = (ids: number[]) => {
    if (ids.length === 1) {
      void db.saved_words.delete(ids[0]!);
      setSelected((prev) => new Set([...prev].filter((id) => id !== ids[0])));
    } else setPendingDelete(ids);
  };

  const exportCsv = () => {
    const blob = new Blob([toCsv(words)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jahover-so-tu-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const download = (content: string, type: string, name: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () =>
    download(exportNotebookJson(words), 'application/json;charset=utf-8', `jahover-so-tu-${new Date().toISOString().slice(0, 10)}.json`);

  const importJson = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    if (file.size > BACKUP_MAX_BYTES) {
      setNotice({ kind: 'error', text: 'Tệp sao lưu quá lớn (tối đa 5 MB).' });
      return;
    }
    const parsed = parseNotebookBackup(await file.text());
    if (!parsed.ok) {
      setNotice({ kind: 'error', text: parsed.error });
      return;
    }
    try {
      const result = await importNotebookWords(db, parsed.words);
      setNotice({ kind: 'ok', text: describeImport(result, parsed.skippedInvalid) });
    } catch {
      setNotice({ kind: 'error', text: 'Không ghi được vào sổ từ. Hãy thử lại.' });
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-[1040px] bg-canvas px-6 py-6 font-sans text-ink-primary">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">Sổ từ đã lưu</h1>
          <span className="rounded border border-line-subtle bg-surface-2 px-1.5 text-xs tabular-nums text-ink-secondary">
            {load.state === 'ready' ? `${words.length} từ` : load.state === 'loading' ? 'Đang tải…' : 'Lỗi tải'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnSecondary} disabled={!words.length} onClick={exportJson}>
            Sao lưu JSON
          </button>
          <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
            Nhập JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Chọn tệp sao lưu JSON"
            onChange={(event) => void importJson(event.target.files?.[0])}
          />
          <button type="button" className={btnPrimary} disabled={!words.length} onClick={exportCsv}>
            Xuất CSV cho Anki
          </button>
        </div>
      </header>

      {notice && (
        <p
          role="status"
          className={`mt-3 rounded-md border px-3 py-2 text-[13px] ${
            notice.kind === 'ok'
              ? 'border-[var(--accent-border)] bg-accent-subtle text-[var(--accent-subtle-fg)]'
              : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
          }`}
        >
          {notice.text}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-60 max-w-[420px] flex-1">
          <label htmlFor="search" className="sr-only">
            Tìm kiếm từ vựng
          </label>
          <input
            ref={searchRef}
            id="search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo chữ Nhật, cách đọc, nghĩa hoặc ngữ cảnh…"
            className="h-9 w-full rounded-md border border-line-default bg-surface-1 px-2.5 pr-9 text-[13px] text-ink-primary placeholder:text-ink-muted"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line-subtle bg-surface-2 px-1.5 font-mono text-[11px] text-ink-secondary">
            /
          </kbd>
        </div>
        <p className="text-xs text-ink-muted">CSV UTF-8 · ô bắt đầu bằng = + - @ được vô hiệu hóa</p>
      </div>

      {selected.size > 0 && (
        <div className="mt-3 flex items-center justify-between rounded-md border border-[var(--accent-border)] bg-accent-subtle px-3 py-2 text-[13px] font-medium text-[var(--accent-subtle-fg)]">
          <span className="tabular-nums">Đã chọn {selected.size} mục</span>
          <span className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => setSelected(new Set())}>
              Bỏ chọn
            </button>
            <button type="button" className={`${btnDanger} h-7 px-2.5 text-xs`} onClick={() => requestDelete([...selected])}>
              Xóa {selected.size} mục
            </button>
          </span>
        </div>
      )}

      <section className="mt-4 overflow-x-auto rounded-xl border border-line-subtle bg-surface-1" aria-live="polite">
        {load.state === 'loading' && <p className="p-8 text-center text-sm text-ink-secondary">Đang tải sổ từ…</p>}

        {load.state === 'error' && (
          <div role="alert" className="m-4 rounded-md border border-l-[3px] border-[var(--status-danger-border)] border-l-[var(--status-danger-fg)] bg-[var(--status-danger-bg)] p-3 text-[13px] text-[var(--status-danger-fg)]">
            <p className="font-semibold">Không tải được sổ từ từ IndexedDB</p>
            <p className="mt-1">Hãy tải lại trang hoặc kiểm tra dung lượng ổ đĩa.</p>
            <button type="button" className={`${btn} mt-2 h-7 border border-line-default bg-surface-1 px-2.5 text-xs text-ink-primary`} onClick={() => location.reload()}>
              Tải lại
            </button>
          </div>
        )}

        {load.state === 'ready' && words.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <div lang="ja" className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-line-subtle bg-surface-2 font-serif text-2xl text-ink-secondary">
              帳
            </div>
            <h2 className="text-[15px] font-semibold">Sổ từ của bạn đang trống</h2>
            <p className="max-w-[40ch] text-[13px] text-ink-secondary">
              Giữ <kbd className="rounded border border-line-subtle bg-surface-2 px-1 font-mono text-[11px]">Shift</kbd> và trỏ chuột vào một từ, rồi bấm biểu tượng đánh dấu để lưu từ cùng câu ngữ cảnh.
            </p>
          </div>
        )}

        {load.state === 'ready' && words.length > 0 && (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line-subtle bg-surface-2 text-[11px] uppercase tracking-[0.04em] text-ink-muted">
                <th className="w-9 p-3">
                  <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label="Chọn tất cả" />
                </th>
                <th className="p-3">Từ vựng</th>
                <th className="p-3">Nghĩa</th>
                <th className="p-3">Câu ngữ cảnh &amp; Nguồn</th>
                <th className="p-3">Ngày lưu</th>
                <th className="p-3">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    <p className="font-semibold">Không tìm thấy kết quả cho “{query}”</p>
                    <button type="button" className={`${btn} mt-2 h-7 border border-line-default bg-surface-1 px-2.5 text-xs`} onClick={() => setQuery('')}>
                      Xóa từ khóa
                    </button>
                  </td>
                </tr>
              )}
              {visible.map((word) => (
                <tr key={word.id} className="border-b border-line-subtle last:border-b-0 hover:bg-surface-2">
                  <td className="p-3 align-top">
                    <input type="checkbox" checked={selected.has(word.id)} onChange={() => toggle(word.id)} aria-label={`Chọn ${word.term}`} />
                  </td>
                  <td className="p-3 align-top">
                    <div lang="ja" className="text-base font-semibold">{word.term}</div>
                    <div lang="ja" className="text-xs text-ink-secondary">{word.reading}</div>
                  </td>
                  <td className="p-3 align-top">{word.meaning}</td>
                  <td className="max-w-[340px] p-3 align-top">
                    <div lang="ja" className="line-clamp-2 leading-normal">{word.sentence}</div>
                    <div className="mt-1 truncate font-mono text-[11px] text-ink-muted" title={word.url}>{word.url}</div>
                  </td>
                  <td className="whitespace-nowrap p-3 align-top tabular-nums text-ink-secondary">{formatSavedAt(word.createdAt)}</td>
                  <td className="p-3 align-top">
                    <button type="button" className={btnGhost} onClick={() => requestDelete([word.id])} aria-label={`Xóa ${word.term}`}>
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <dialog
        ref={dialogRef}
        onClose={() => setPendingDelete(null)}
        aria-labelledby="confirm-title"
        className="m-auto w-[min(420px,calc(100vw-32px))] rounded-xl border border-[var(--border-popover)] bg-surface-1 p-5 text-ink-primary shadow-[var(--shadow-modal)] backdrop:bg-[var(--bg-overlay)]"
      >
        <h2 id="confirm-title" className="text-base font-bold">Xóa {pendingDelete?.length ?? 0} mục đã chọn?</h2>
        <p className="mt-2 text-[13px] text-ink-secondary">
          Các từ này sẽ bị gỡ khỏi sổ từ trên máy. Hãy xuất CSV trước nếu bạn muốn giữ bản sao.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" autoFocus className={`${btn} border border-line-default bg-surface-1 hover:bg-surface-2`} onClick={() => setPendingDelete(null)}>
            Hủy
          </button>
          <button type="button" className={btnDanger} onClick={() => void confirmDelete()}>
            Xóa ngay
          </button>
        </div>
      </dialog>
    </main>
  );
}
