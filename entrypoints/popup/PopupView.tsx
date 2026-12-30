export interface PopupViewProps {
  version: string;
  enabled: boolean;
  /** Tên miền tab hiện tại; null khi là trang nội bộ của trình duyệt. */
  hostname: string | null;
  /** Mục `disabledHosts` đang chặn tab hiện tại (có thể là tên miền cha), hoặc null. */
  blockedBy: string | null;
  dictionaryLabel: string;
  aiLabel: string;
  notebookCount: number;
  onToggleEnabled: () => void;
  onToggleHost: () => void;
  onOpenSidePanel: () => void;
  onOpenNotebook: () => void;
  onOpenSettings: () => void;
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]';
const btn = `inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors active:scale-[0.98] ${focusRing}`;
const btnPrimary = `${btn} w-full bg-accent text-accent-fg hover:bg-accent-hover`;
const btnSecondary = `${btn} flex-1 border border-line-default bg-surface-1 text-ink-primary hover:bg-surface-2`;

function Switch({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${
        checked ? 'border-transparent bg-accent' : 'border-line-default bg-surface-2'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-[left] ${checked ? 'left-[18px]' : 'left-0.5'}`}
      />
    </button>
  );
}

/** Giao diện thuần của Toolbar Popup (320px); logic `browser.*` nằm ở PopupApp. */
export function PopupView({
  version,
  enabled,
  hostname,
  blockedBy,
  dictionaryLabel,
  aiLabel,
  notebookCount,
  onToggleEnabled,
  onToggleHost,
  onOpenSidePanel,
  onOpenNotebook,
  onOpenSettings,
}: PopupViewProps) {
  const hostOn = blockedBy === null;
  return (
    <div className="w-[320px] bg-canvas font-sans text-ink-primary">
      <header className="flex h-12 items-center justify-between border-b border-line-subtle px-3">
        <div className="flex items-center gap-2">
          <img src="/icon/32.png" alt="" width={20} height={20} className="rounded" />
          <h1 className="m-0 text-sm font-bold">JAHOVER</h1>
        </div>
        <span className="text-[11px] text-ink-muted tabular-nums">v{version}</span>
      </header>

      <section className="flex flex-col gap-3 border-b border-line-subtle px-3 py-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px]">Tra từ khi rê chuột</span>
          <Switch checked={enabled} label="Bật hoặc tắt tra từ toàn cục" onChange={onToggleEnabled} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {hostname ? (
              <>
                <p className="m-0 truncate text-[13px]">
                  Trang này: <span className="font-medium">{hostname}</span>
                </p>
                {!hostOn && blockedBy !== hostname && (
                  <p className="m-0 text-[11px] text-ink-muted">Đang tắt (theo {blockedBy})</p>
                )}
              </>
            ) : (
              <p className="m-0 text-[12px] leading-[1.4] text-ink-muted">Không chạy trên trang nội bộ của trình duyệt.</p>
            )}
          </div>
          <Switch
            checked={hostname !== null && hostOn}
            disabled={hostname === null}
            label="Bật hoặc tắt tra từ cho trang này"
            onChange={onToggleHost}
          />
        </div>
      </section>

      <section className="flex flex-col gap-1 border-b border-line-subtle px-3 py-3 text-xs text-ink-secondary tabular-nums">
        <p className="m-0">Từ điển: {dictionaryLabel}</p>
        <p className="m-0">Nguồn AI: {aiLabel}</p>
      </section>

      <section className="flex flex-col gap-2 px-3 py-3">
        <button type="button" className={btnPrimary} onClick={onOpenSidePanel}>
          Mở Side Panel ngữ pháp ↗
        </button>
        <div className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={onOpenNotebook}>
            Sổ từ ({notebookCount})
          </button>
          <button type="button" className={btnSecondary} onClick={onOpenSettings}>
            Cài đặt AI ⚙
          </button>
        </div>
      </section>
    </div>
  );
}
