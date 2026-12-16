import type { KanjiRecord } from '../../tools/data-pipeline/types.ts';
import { formatKanjiGrade, kangxiRadicalGlyph, visibleComponents } from './kanjiMeta.ts';

/** Mở rộng an toàn cho nghĩa Việt (T010) và nhãn JLPT cộng đồng (T006). */
export type KanjiRecordWithMeta = KanjiRecord & {
  meaningsVi?: string[];
  jlpt?: string;
};

export type KanjiViewState =
  | { kind: 'loading'; literal: string }
  | { kind: 'ready'; literal: string; record: KanjiRecordWithMeta | null }
  | { kind: 'error'; literal: string; message: string };

export interface KanjiDrawerProps {
  state: KanjiViewState;
  onBack: () => void;
  onLookupCompound?: (word: string) => void;
}

const MAX_COMPOUNDS = 6;

export function KanjiDrawer({ state, onBack, onLookupCompound }: KanjiDrawerProps) {
  return (
    <div className="jh-kanji-drawer">
      <div>
        <button type="button" className="jh-btn jh-back-btn" onClick={onBack}>
          ← Quay lại từ vựng
        </button>
      </div>

      {state.kind === 'loading' && (
        <div className="jh-kanji-hero">
          <div className="jh-kanji-box" lang="ja">
            <span>{state.literal}</span>
          </div>
          <div className="jh-kanji-meta">
            <div className="jh-skeleton" style={{ height: 18, width: 88 }} />
            <div className="jh-skeleton" style={{ height: 14, width: 140 }} />
            <div className="jh-skeleton" style={{ height: 14, width: 110 }} />
          </div>
        </div>
      )}

      {state.kind === 'error' && (
        <div className="jh-banner" role="alert">
          <div className="jh-banner-title">Không tải được chi tiết chữ {state.literal}</div>
          <div>{state.message}</div>
        </div>
      )}

      {state.kind === 'ready' && !state.record && (
        <div className="jh-kanji-hero">
          <div className="jh-kanji-box" lang="ja">
            <span>{state.literal}</span>
          </div>
          <div className="jh-kanji-meta">
            <div className="jh-kanji-empty">Chưa có dữ liệu chi tiết cho chữ này trong KANJIDIC2.</div>
          </div>
        </div>
      )}

      {state.kind === 'ready' && state.record && (
        <KanjiDetails record={state.record} onLookupCompound={onLookupCompound} />
      )}
    </div>
  );
}

function KanjiDetails({
  record,
  onLookupCompound,
}: {
  record: KanjiRecordWithMeta;
  onLookupCompound?: (word: string) => void;
}) {
  const gradeLabel = formatKanjiGrade(record.grade);
  const radicalGlyph = kangxiRadicalGlyph(record.radical);
  const components = visibleComponents(record.literal, record.components);
  const hasVi = Boolean(record.meaningsVi?.length);
  const hasEn = record.meaningsEn.length > 0;
  const hasReadingsOrMeanings = record.on.length > 0 || record.kun.length > 0 || hasVi || hasEn;
  const compounds = record.compounds.slice(0, MAX_COMPOUNDS);

  return (
    <>
      <div className="jh-kanji-hero">
        <div className="jh-kanji-box" lang="ja">
          <span>{record.literal}</span>
        </div>

        <div className="jh-kanji-meta">
          {record.hanViet.length > 0 && (
            <div className="jh-kanji-seals">
              {record.hanViet.map((hv) => (
                <span key={hv} className="jh-badge jh-badge-seal">
                  {hv}
                </span>
              ))}
            </div>
          )}

          {(record.strokes > 0 || gradeLabel || record.jlpt) && (
            <div className="jh-kanji-meta-line tabular">
              {record.strokes > 0 && (
                <span>
                  <strong>{record.strokes}</strong> nét
                </span>
              )}
              {record.strokes > 0 && gradeLabel && <span aria-hidden="true">·</span>}
              {gradeLabel && <span>{gradeLabel}</span>}
              {record.jlpt && (
                <span className="jh-badge jh-badge-neutral" title="Dữ liệu JLPT cộng đồng mang tính tham khảo">
                  {record.jlpt} · tham khảo
                </span>
              )}
            </div>
          )}

          {(radicalGlyph || components.length > 0) && (
            <div className="jh-kanji-meta-line">
              {radicalGlyph && (
                <span>
                  Bộ thủ: <strong lang="ja">{radicalGlyph}</strong>{' '}
                  <span className="tabular jh-muted">(#{record.radical})</span>
                </span>
              )}
              {radicalGlyph && components.length > 0 && <span aria-hidden="true">·</span>}
              {components.length > 0 && (
                <span>
                  Thành phần: <span lang="ja">{components.join(', ')}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {hasReadingsOrMeanings && (
        <div className="jh-kanji-section">
          <div className="jh-kanji-section-label">Âm đọc &amp; Nghĩa</div>

          {record.on.length > 0 && (
            <div className="jh-reading-row">
              <span className="jh-reading-key">ON</span>
              <span lang="ja">{record.on.join('、')}</span>
            </div>
          )}

          {record.kun.length > 0 && (
            <div className="jh-reading-row">
              <span className="jh-reading-key">KUN</span>
              <span lang="ja">{record.kun.join('、')}</span>
            </div>
          )}

          {(hasVi || hasEn) && (
            <div className="jh-reading-row jh-meaning-row">
              <span className="jh-reading-key">Nghĩa</span>
              <div className="jh-meaning-body">
                {hasVi ? (
                  <>
                    <div>
                      <span>{record.meaningsVi!.join(', ')}</span>{' '}
                      <span className="jh-badge jh-badge-warning">dịch máy</span>
                    </div>
                    {hasEn && <div className="jh-kanji-en-sub">EN: {record.meaningsEn.join(', ')}</div>}
                  </>
                ) : (
                  <div>
                    <span>{record.meaningsEn.join(', ')}</span>{' '}
                    <span className="jh-badge jh-badge-info">EN</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {compounds.length > 0 && (
        <div className="jh-kanji-section">
          <div className="jh-kanji-section-label">Từ ghép thông dụng</div>
          <div className="jh-compound-grid">
            {compounds.map((c) => (
              <button
                key={c.id}
                type="button"
                className="jh-compound-item"
                title={`Tra từ ${c.word}`}
                onClick={() => onLookupCompound?.(c.word)}
              >
                <div className="jh-compound-word" lang="ja">
                  {c.word}
                </div>
                {c.reading && (
                  <div className="jh-compound-reading" lang="ja">
                    {c.reading}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
