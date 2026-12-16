import { createElement, Fragment } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { browser } from 'wxt/browser';
import tokensCss from '../../assets/tokens.css?inline';
import type { DictionaryStatus } from '../../core/db/import.ts';
import type { LookupResult } from '../../core/japanese/lookup.ts';
import type { MessageResponse, MessageResultMap, SaveWordPayload, SaveWordResult } from '../../core/messages.ts';
import { DEFAULT_SETTINGS, settingsForHost, type PageSettings } from '../../core/settings.ts';
import { HoverPopup, type PopupViewState } from './HoverPopup.tsx';
import type { KanjiRecordWithMeta, KanjiViewState } from './KanjiDrawer.tsx';
import popupCss from './popup.css?inline';
import { unionRects, type RectLike } from './position.ts';
import { translateLocally } from './quickTranslate.ts';
import type { ScanResult } from './scan.ts';
import { readPageSelection } from './selection.ts';
import { SelectionBar, type SelectionBarState } from './SelectionBar.tsx';
import { speakJapanese, subscribeJapaneseVoice } from './speech.ts';
import { createHoverTrigger } from './trigger.ts';

function isVerticalRange(range: Range | undefined): boolean {
  const el =
    range?.startContainer instanceof Element
      ? range.startContainer
      : range?.startContainer.parentElement;
  if (!el) return false;
  return getComputedStyle(el).writingMode.startsWith('vertical');
}

function pointRect(x: number, y: number): RectLike {
  return { left: x, top: y, right: x + 1, bottom: y + 18, width: 1, height: 18 };
}

function collectRects(ranges: Range[]): RectLike[] {
  const rects: RectLike[] = [];
  for (const range of ranges) {
    for (const r of range.getClientRects()) {
      if (r.width > 0 || r.height > 0) {
        rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
      }
    }
  }
  return rects;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main(ctx) {
    let settings = settingsForHost(DEFAULT_SETTINGS, location.hostname);
    let view: PopupViewState = { kind: 'hidden' };
    let kanjiView: KanjiViewState | null = null;
    let selectionBar: SelectionBarState | null = null;
    let pinned = false;
    let hasJaVoice = false;
    let savedIds = new Set<number>();
    let lastPointer = { x: 0, y: 0 };
    let lookupSeq = 0;
    let kanjiSeq = 0;
    let translateAbort: AbortController | null = null;
    let dictionaryTimer: number | undefined;

    // Shadow DOM cô lập 2 chiều tuyệt đối: tạo lười khi lần đầu cần hiển thị popup.
    let host: HTMLDivElement | null = null;
    let reactRoot: Root | null = null;

    const ensureShadowUi = () => {
      if (reactRoot) return;
      host = document.createElement('div');
      host.setAttribute('data-jahover-root', '');
      const shadow = host.attachShadow({ mode: 'open' });
      // Script của trang chạm được vào shadow root mở. Chặn cú bấm giả trước khi tới React, nếu không
      // trang có thể tự lưu từ hoặc tự gửi câu tới AI bằng key của người dùng (NFR-06, NFR-07).
      shadow.addEventListener(
        'click',
        (event) => {
          if (!event.isTrusted) event.stopImmediatePropagation();
        },
        { capture: true },
      );

      const style = document.createElement('style');
      style.textContent = `${tokensCss}\n${popupCss}`;
      shadow.appendChild(style);

      const mount = document.createElement('div');
      shadow.appendChild(mount);
      document.documentElement.appendChild(host);
      reactRoot = createRoot(mount);
    };

    const closePopup = () => {
      lookupSeq++;
      kanjiSeq++;
      pinned = false;
      kanjiView = null;
      if (view.kind === 'hidden') return;
      view = { kind: 'hidden' };
      render();
    };

    const handleSelectKanji = async (literal: string) => {
      pinned = true;
      const seq = ++kanjiSeq;
      kanjiView = { kind: 'loading', literal };
      render();

      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'KANJI_GET',
          literal,
        })) as MessageResponse<KanjiRecordWithMeta | null> | undefined;
        if (seq !== kanjiSeq || view.kind === 'hidden') return;
        if (!reply) {
          kanjiView = { kind: 'error', literal, message: 'Không nhận được phản hồi từ từ điển.' };
        } else if (!reply.success) {
          kanjiView = { kind: 'error', literal, message: reply.message || 'Từ điển chưa sẵn sàng.' };
        } else {
          kanjiView = { kind: 'ready', literal, record: reply.data };
        }
        render();
      } catch {
        if (seq !== kanjiSeq || view.kind === 'hidden') return;
        kanjiView = { kind: 'error', literal, message: 'Không thể kết nối nền mở rộng.' };
        render();
      }
    };

    const handleLookupCompound = async (word: string) => {
      if (view.kind !== 'results') return;
      const seq = ++lookupSeq;
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'LOOKUP',
          text: word,
        })) as MessageResponse<LookupResult> | undefined;
        if (seq !== lookupSeq || !reply?.success || !reply.data.entries.length || view.kind !== 'results') return;
        kanjiSeq++;
        kanjiView = null;
        savedIds = new Set();
        view = {
          ...view,
          matchedText: word,
          entries: reply.data.entries,
        };
        render();
      } catch {
        // Giữ nguyên ngăn Kanji nếu không tra được từ ghép.
      }
    };

    const handleSaveWord = async (termId: number, payload: SaveWordPayload) => {
      try {
        const res = (await browser.runtime.sendMessage({
          type: 'WORD_SAVE',
          ...payload,
        })) as MessageResponse<SaveWordResult> | undefined;
        if (res?.success) {
          savedIds = new Set(savedIds).add(termId);
          render();
        }
      } catch {
        // Bỏ qua khi extension vừa tải lại.
      }
    };

    const closeSelectionBar = () => {
      translateAbort?.abort();
      translateAbort = null;
      if (!selectionBar) return;
      selectionBar = null;
      render();
    };

    const handleQuickTranslate = async () => {
      if (!selectionBar || selectionBar.evaluation.kind !== 'valid') return;
      translateAbort?.abort();
      const controller = new AbortController();
      translateAbort = controller;
      const text = selectionBar.evaluation.text;
      selectionBar = { ...selectionBar, translate: { kind: 'loading' } };
      render();

      const res = await translateLocally(text, controller.signal, (downloadPercent) => {
        if (controller.signal.aborted || !selectionBar) return;
        selectionBar = { ...selectionBar, translate: { kind: 'loading', downloadPercent } };
        render();
      });
      if (controller.signal.aborted || !selectionBar) return;

      if (res.ok) {
        selectionBar = { ...selectionBar, translate: { kind: 'ready', text: res.text, source: res.source } };
      } else if (res.reason === 'unavailable') {
        selectionBar = { ...selectionBar, translate: { kind: 'unavailable', message: res.message } };
      } else if (res.reason !== 'aborted') {
        selectionBar = { ...selectionBar, translate: { kind: 'notice', message: res.message } };
      }
      render();
    };

    const handleAnalyzeGrammar = () => {
      if (!selectionBar || selectionBar.evaluation.kind !== 'valid') return;
      const sentence = selectionBar.evaluation.text;
      // Gửi ngay trong thao tác bấm để background gọi sidePanel.open() đồng bộ (FR-14).
      void browser.runtime
        .sendMessage({ type: 'GRAMMAR_OPEN', sentence })
        .then((reply) => {
          const res = reply as MessageResponse<{ requestId: string }> | undefined;
          if (!selectionBar) return;
          if (res?.success) {
            closeSelectionBar();
          } else {
            selectionBar = {
              ...selectionBar,
              translate: { kind: 'notice', message: res?.message || 'Không mở được Side Panel ngữ pháp.' },
            };
            render();
          }
        })
        .catch(() => {
          // Extension vừa tải lại.
        });
    };

    const syncSelection = () => {
      if (!settings.enabled) {
        closeSelectionBar();
        return;
      }
      const next = readPageSelection(host);
      if (!next) {
        closeSelectionBar();
        return;
      }
      // Không chồng chéo với popup hover đang mở.
      if (!pinned && view.kind !== 'hidden') closePopup();
      translateAbort?.abort();
      translateAbort = null;
      selectionBar = {
        evaluation: next.evaluation,
        anchor: next.anchor,
        translate: { kind: 'idle' },
      };
      render();
    };

    const render = () => {
      if (view.kind === 'hidden' && !selectionBar && !reactRoot) return;
      ensureShadowUi();
      reactRoot?.render(
        createElement(
          Fragment,
          null,
          createElement(HoverPopup, {
            view,
            kanji: kanjiView,
            pinned,
            hasJaVoice,
            savedIds,
            onTogglePin: () => {
              pinned = !pinned;
              render();
            },
            onClose: closePopup,
            onSpeak: (text) => void speakJapanese(text),
            onSaveWord: (termId, payload) => void handleSaveWord(termId, payload),
            onSelectKanji: (literal) => void handleSelectKanji(literal),
            onBackFromKanji: () => {
              kanjiSeq++;
              kanjiView = null;
              render();
            },
            onLookupCompound: (word) => void handleLookupCompound(word),
          }),
          createElement(SelectionBar, {
            state: selectionBar,
            hasJaVoice,
            onQuickTranslate: () => void handleQuickTranslate(),
            onAnalyzeGrammar: handleAnalyzeGrammar,
            onSpeak: (text) => void speakJapanese(text),
            onClose: closeSelectionBar,
          }),
        ),
      );
    };

    const readDictionaryStatus = async (): Promise<DictionaryStatus | null> => {
      try {
        const reply = (await browser.runtime.sendMessage({ type: 'DICT_ENSURE' })) as
          | MessageResponse<MessageResultMap['DICT_ENSURE']>
          | undefined;
        return reply?.success ? reply.data.status : null;
      } catch {
        return null;
      }
    };

    /** Cập nhật tiến trình khi popup "đang nạp" còn mở; nạp xong thì tra lại đúng chỗ đang trỏ. */
    const watchDictionary = (scan: ScanResult) => {
      clearInterval(dictionaryTimer);
      dictionaryTimer = ctx.setInterval(async () => {
        const status = view.kind === 'not-ready' ? await readDictionaryStatus() : null;
        if (view.kind !== 'not-ready') {
          clearInterval(dictionaryTimer);
          return;
        }
        if (!status) return;
        if (status.state !== 'importing') clearInterval(dictionaryTimer);
        if (status.state === 'ready') {
          pinned = false;
          void handleScan(scan);
          return;
        }
        view = { ...view, status };
        render();
      }, 1000);
    };

    const handleScan = async (scan: ScanResult | null) => {
      if (pinned) return;
      if (!scan) {
        if (view.kind !== 'hidden') {
          view = { kind: 'hidden' };
          render();
        }
        return;
      }

      const seq = ++lookupSeq;
      let reply: MessageResponse<LookupResult> | undefined;
      try {
        reply = (await browser.runtime.sendMessage({
          type: 'LOOKUP',
          text: scan.text,
        })) as MessageResponse<LookupResult> | undefined;
      } catch {
        return;
      }
      if (seq !== lookupSeq || pinned) return;

      if (!reply) return;
      if (!reply.success) {
        if (reply.errorCode === 'DICT_NOT_READY') {
          const dictStatus = await readDictionaryStatus();
          if (seq !== lookupSeq || pinned) return;
          const fallbackRanges = scan.ranges(Math.min(2, scan.text.length));
          const anchor = unionRects(collectRects(fallbackRanges)) ?? pointRect(lastPointer.x, lastPointer.y);
          view = {
            kind: 'not-ready',
            status: dictStatus,
            anchor,
            vertical: isVerticalRange(fallbackRanges[0]),
          };
          render();
          watchDictionary(scan);
        }
        return;
      }

      const { entries, matchedLength } = reply.data;
      if (!entries.length || matchedLength <= 0) {
        if (view.kind !== 'hidden') {
          view = { kind: 'hidden' };
          render();
        }
        return;
      }

      const ranges = scan.ranges(matchedLength);
      const highlights = collectRects(ranges);
      const anchor = unionRects(highlights) ?? pointRect(lastPointer.x, lastPointer.y);
      savedIds = new Set();
      view = {
        kind: 'results',
        matchedText: scan.text.slice(0, matchedLength),
        sentence: scan.text,
        entries,
        anchor,
        highlights,
        vertical: isVerticalRange(ranges[0]),
      };
      render();
    };

    const refreshSettings = async () => {
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'SETTINGS_GET',
          host: location.hostname,
        })) as MessageResponse<PageSettings> | undefined;
        if (reply?.success) settings = reply.data;
      } catch {
        // Extension vừa được cập nhật: giữ cài đặt đang có.
      }
      if (!settings.enabled) {
        trigger.stop();
        closePopup();
        closeSelectionBar();
      }
    };

    const trigger = createHoverTrigger(
      () => settings,
      (result) => void handleScan(result),
    );

    const stopVoiceWatch = subscribeJapaneseVoice((available) => {
      if (hasJaVoice === available) return;
      hasJaVoice = available;
      if (view.kind !== 'hidden' || selectionBar) render();
    });

    // Bốn listener dưới bỏ qua sự kiện do script của trang tự phát (isTrusted = false).
    ctx.addEventListener(
      document,
      'mousemove',
      (event: MouseEvent) => {
        if (!event.isTrusted) return;
        lastPointer = { x: event.clientX, y: event.clientY };
        trigger.onMouseMove(event);
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(
      document,
      'keydown',
      (event: KeyboardEvent) => {
        if (!event.isTrusted) return;
        if (event.key === 'Escape' && (view.kind !== 'hidden' || selectionBar)) {
          closePopup();
          closeSelectionBar();
          return;
        }
        trigger.onKeyDown(event);
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(
      document,
      'mouseup',
      (event: MouseEvent) => {
        if (!event.isTrusted) return;
        if (host && event.composedPath().includes(host)) return;
        // Chờ trình duyệt hoàn tất cập nhật Selection sau mouseup.
        setTimeout(syncSelection, 0);
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(
      document,
      'keyup',
      (event: KeyboardEvent) => {
        if (!event.isTrusted) return;
        if (event.key === 'Escape') return;
        if (host && event.composedPath().includes(host)) return;
        if (event.shiftKey || event.key.startsWith('Arrow')) syncSelection();
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(document, 'selectionchange', () => {
      if (!selectionBar) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) closeSelectionBar();
    });

    // Bấm ra ngoài Shadow DOM host thì đóng popup và thanh bôi đen (FR-08, FR-12).
    ctx.addEventListener(
      document,
      'pointerdown',
      (event: PointerEvent) => {
        if (view.kind === 'hidden' && !selectionBar) return;
        if (host && event.composedPath().includes(host)) return;
        closePopup();
        closeSelectionBar();
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(document.documentElement, 'mouseleave', trigger.onMouseLeave);
    ctx.addEventListener(
      window,
      'scroll',
      () => {
        if (!pinned && view.kind !== 'hidden') closePopup();
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(document, 'visibilitychange', () => {
      if (!document.hidden) void refreshSettings();
    });

    ctx.onInvalidated(() => {
      trigger.stop();
      stopVoiceWatch();
      translateAbort?.abort();
      reactRoot?.unmount();
      reactRoot = null;
      host?.remove();
      host = null;
    });

    void refreshSettings();
  },
});
