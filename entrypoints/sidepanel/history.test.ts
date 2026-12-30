import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeAIConfig } from '../../core/aiConfig.ts';
import { createDb, type JahoverDb } from '../../core/db/schema.ts';
import type { GrammarHistoryItem } from '../../core/grammar/cache.ts';
import type { GrammarResult } from '../../core/grammar/prompt.ts';
import { createSidePanelController, type SidePanelState } from './controller.ts';
import { SidePanelHistory } from './SidePanelHistory.tsx';
import { SidePanelView } from './SidePanelView.tsx';

const databases: JahoverDb[] = [];
afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()));
});

const result: GrammarResult = {
  natural: 'Tôi đọc sách.',
  literal: 'Đọc sách.',
  chunks: [{ text: '本を読みます。', reading: 'ほんをよみます', role: 'Vị ngữ' }],
  particles: [],
  patterns: [],
  nuance: 'Lịch sự.',
};
const item: GrammarHistoryItem = { hash: 'h1', sentence: '本を読みます。', result, model: 'm1', lastUsed: 1_700_000_000_000 };

describe('Lịch sử Side Panel', () => {
  it('showCachedEntry mở lại kết quả cached, không gọi AI, và cập nhật lastUsed', async () => {
    const db = createDb(`history-${crypto.randomUUID()}`);
    databases.push(db);
    await db.grammar_cache.put({ hash: 'h1', sentence: item.sentence, result, model: 'm1', promptVersion: 'v', createdAt: 1, lastUsed: 1 });
    const complete = vi.fn();
    const states: SidePanelState[] = [];
    const controller = createSidePanelController({
      db,
      windowId: 1,
      store: {
        async get() { return {}; },
        onChanged: { addListener() {}, removeListener() {} },
      } as never,
      initialConfig: normalizeAIConfig({ provider: 'gemini', apiKey: 'k' }),
      saveConfig: async () => {},
      onState: (state) => states.push(state),
      createProvider: () => ({ id: 'gemini', complete }),
      page: new EventTarget(),
    });

    controller.showCachedEntry(item);
    const last = states.at(-1);
    expect(last).toMatchObject({ status: 'done', sentence: item.sentence });
    expect(last?.status === 'done' && last.outcome).toEqual({ kind: 'structured', result, model: 'm1', cached: true });
    expect(complete).not.toHaveBeenCalled();
    await vi.waitFor(async () => expect((await db.grammar_cache.get('h1'))!.lastUsed).toBeGreaterThan(1));
    controller.dispose();
  });

  it('màn Lịch sử hiện câu, bản dịch, nút xóa; trạng thái trống có hướng dẫn', () => {
    const noop = () => {};
    const html = renderToStaticMarkup(createElement(SidePanelHistory, { items: [item], onBack: noop, onOpen: noop, onDelete: noop }));
    expect(html).toContain('本を読みます。');
    expect(html).toContain('Tôi đọc sách.');
    expect(html).toContain('Xóa khỏi lịch sử');
    const empty = renderToStaticMarkup(createElement(SidePanelHistory, { items: [], onBack: noop, onOpen: noop, onDelete: noop }));
    expect(empty).toContain('Chưa có câu nào');
  });

  it('nút Lịch sử có badge số lượng; ở trạng thái trống hiện gợi ý xem lại', () => {
    const base = {
      state: { status: 'idle' } as SidePanelState,
      config: normalizeAIConfig({ provider: 'gemini', apiKey: 'k' }),
      hasJaVoice: false,
      onSpeak: () => {},
      onAcceptPrivacy: () => {},
      onCancel: () => {},
      onRetry: () => {},
      onReanalyze: () => {},
      onDismissAborted: () => {},
      onOpenSettings: () => {},
    };
    const html = renderToStaticMarkup(createElement(SidePanelView, { ...base, historyCount: 7, onOpenHistory: () => {} }));
    expect(html).toContain('Lịch sử (7 câu)');
    expect(html).toContain('Xem 7 câu đã phân tích gần đây');
    expect(renderToStaticMarkup(createElement(SidePanelView, base))).not.toContain('Lịch sử');
  });
});
