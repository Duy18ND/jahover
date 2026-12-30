import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { browser } from 'wxt/browser';
import tokensCss from '../../assets/tokens.css?inline';
import type { DictionaryStatus } from '../../core/db/import.ts';
import type { LookupEntry, LookupResult } from '../../core/japanese/lookup.ts';
import type {
  MessageResponse,
  MessageResultMap,
  PhraseStudyResult,
  SaveWordPayload,
  SaveWordResult,
  SentenceAiStudyResult,
} from '../../core/messages.ts';
import { DEFAULT_SETTINGS, settingsForHost, type PageSettings } from '../../core/settings.ts';
import type { KanjiRecord } from '../../tools/data-pipeline/types.ts';
import { HoverPopup, type PopupViewState, type StudyModalMode } from './HoverPopup.tsx';
import type { KanjiRecordWithMeta, KanjiViewState } from './KanjiDrawer.tsx';
import popupCss from './popup.css?inline';
import { isKanjiChar } from './posLabels.ts';
import { unionRects, type RectLike } from './position.ts';
import { prewarmLocalTranslator, translateLocally } from './quickTranslate.ts';
import { expandNaturalPhraseLength, scanAt, type ScanResult } from './scan.ts';
import { readPageSelection } from './selection.ts';
import { speakJapanese, subscribeJapaneseVoice } from './speech.ts';
import { createHoverTrigger, type TriggerSource } from './trigger.ts';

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

function extractUniqueKanjiFromStrings(strings: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const str of strings) {
    for (const ch of str) {
      if (ch !== '々' && isKanjiChar(ch) && !seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
        if (out.length >= 36) return out;
      }
    }
  }
  return out;
}

function isInteractivePageElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a[href], button, input, textarea, select, label, summary, [role="button"], [role="link"], [contenteditable="true"]',
    ),
  );
}

/** Khoảng đệm (ms) giữ Modal mở khi người dùng di chuột từ chữ Nhật vào trong Modal. */
const HOVER_BRIDGE_GRACE_MS = 340;
/** Khoảng trễ cực ngắn (ms) trước khi tự gọi AI trên vùng bôi đen câu dài (hủy ngay nếu người dùng bấm mở Side Panel). */
const AUTO_SENTENCE_AI_DELAY_MS = 180;
/** Khoảng trễ nhỏ (ms) để nạp trước Kanji/ngữ pháp câu khi giữ Shift trỏ nhanh mà không làm chậm benchmark hover liên tục. */
const INSTANT_SENTENCE_PREFETCH_DELAY_MS = 110;

export default defineContentScript({
  matches: ['<all_urls>'],
  main(ctx) {
    let settings = settingsForHost(DEFAULT_SETTINGS, location.hostname);
    let view: PopupViewState = { kind: 'hidden' };
    let kanjiView: KanjiViewState | null = null;
    let entryKanji: KanjiRecord[] = [];
    /** Chỉ bật khi người dùng chủ động bấm nút Ghim 📌 trên thanh đầu Modal. */
    let pinned = false;
    /** Giữ Modal mở khi rời chuột ra khoảng trắng (sau click đúp / tô chuột / mở tab), nhưng VẪN cho phép trỏ chuột sang từ Nhật mới để tra tiếp mượt mà. */
    let stickyOpen = false;
    let hasJaVoice = false;
    let savedIds = new Set<number>();
    let savedVocabKeys = new Set<string>();
    let lastPointer = { x: 0, y: 0 };
    let lookupSeq = 0;
    let kanjiSeq = 0;
    let sentenceSeq = 0;
    let translateAbort: AbortController | null = null;
    let closeGraceTimer: ReturnType<typeof setTimeout> | undefined;
    let autoAiTimer: ReturnType<typeof setTimeout> | undefined;
    let sentencePrefetchTimer: ReturnType<typeof setTimeout> | undefined;
    let dictionaryTimer: number | undefined;

    let host: HTMLDivElement | null = null;
    let reactRoot: Root | null = null;

    const clearCloseGrace = () => {
      if (closeGraceTimer !== undefined) {
        clearTimeout(closeGraceTimer);
        closeGraceTimer = undefined;
      }
    };

    const clearAutoAiTimer = () => {
      if (autoAiTimer !== undefined) {
        clearTimeout(autoAiTimer);
        autoAiTimer = undefined;
      }
    };

    const clearSentencePrefetchTimer = () => {
      if (sentencePrefetchTimer !== undefined) {
        clearTimeout(sentencePrefetchTimer);
        sentencePrefetchTimer = undefined;
      }
    };

    const ensureShadowUi = () => {
      if (reactRoot) return;
      host = document.createElement('div');
      host.setAttribute('data-jahover-root', '');
      const shadow = host.attachShadow({ mode: 'open' });
      // Chặn cú bấm giả từ script của trang (NFR-06, NFR-07).
      shadow.addEventListener(
        'click',
        (event) => {
          if (!event.isTrusted) event.stopImmediatePropagation();
        },
        { capture: true },
      );
      shadow.addEventListener('mouseenter', () => {
        clearCloseGrace();
      });

      const style = document.createElement('style');
      style.textContent = `${tokensCss}\n${popupCss}`;
      shadow.appendChild(style);

      const mount = document.createElement('div');
      shadow.appendChild(mount);
      document.documentElement.appendChild(host);
      reactRoot = createRoot(mount);
    };

    const closePopup = () => {
      clearCloseGrace();
      clearAutoAiTimer();
      clearSentencePrefetchTimer();
      translateAbort?.abort();
      translateAbort = null;
      lookupSeq++;
      kanjiSeq++;
      sentenceSeq++;
      pinned = false;
      stickyOpen = false;
      kanjiView = null;
      entryKanji = [];
      if (view.kind === 'hidden') return;
      view = { kind: 'hidden' };
      render();
    };

    const loadEntryKanji = async (seq: number, texts: readonly string[]) => {
      const literals = extractUniqueKanjiFromStrings(texts);
      if (!literals.length) {
        entryKanji = [];
        return;
      }
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'KANJI_BATCH',
          literals,
        })) as MessageResponse<KanjiRecord[]> | undefined;
        if (seq !== lookupSeq || view.kind !== 'results') return;
        entryKanji = reply?.success ? reply.data : [];
        render();
      } catch {
        // Bỏ qua nếu nền bận.
      }
    };

    const loadPhraseOffline = async (seq: number, phraseText: string) => {
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'PHRASE_STUDY',
          text: phraseText,
        })) as MessageResponse<PhraseStudyResult> | undefined;
        if (seq !== lookupSeq || view.kind !== 'results') return;
        if (reply?.success) {
          entryKanji = reply.data.kanji;
          view = { ...view, phraseOffline: reply.data.phrase };
          render();
        }
      } catch {
        // Giữ nguyên dữ liệu từ điển sẵn có.
      }
    };

    const runLocalTranslationForView = async (seq: number, textToTranslate: string) => {
      translateAbort?.abort();
      const controller = new AbortController();
      translateAbort = controller;
      const res = await translateLocally(textToTranslate, controller.signal);
      if (controller.signal.aborted || seq !== lookupSeq || view.kind !== 'results') return;
      if (res.ok) {
        view = { ...view, localTranslation: { text: res.text, source: res.source } };
        render();
      }
    };

    const prefetchSentenceOffline = (seq: number, fullSentence: string) => {
      const trimmed = fullSentence.trim();
      if (!trimmed) return;
      void browser.runtime
        .sendMessage({ type: 'PHRASE_STUDY', text: trimmed })
        .then((reply) => {
          const res = reply as MessageResponse<PhraseStudyResult> | undefined;
          if (seq !== lookupSeq || view.kind !== 'results') return;
          if (res?.success) {
            view = { ...view, sentenceOffline: res.data };
            render();
          }
        })
        .catch(() => {});
    };

    const triggerSentenceStudy = async (acceptConsent = false) => {
      if (view.kind !== 'results') return;
      const fullSentence = (view.getSentence?.() || view.sentence).trim();
      if (!fullSentence) return;

      const sSeq = ++sentenceSeq;
      const lSeq = lookupSeq;
      const alreadyHasSentenceOffline = Boolean(view.sentenceOffline);
      view = { ...view, sentenceAi: { kind: 'loading' } };
      render();

      // 1. Tải tức thì từ vựng + chữ Hán offline của toàn câu (< 15 ms) nếu chưa nạp sẵn + dịch cục bộ nếu có
      if (!alreadyHasSentenceOffline) {
        void browser.runtime
          .sendMessage({ type: 'PHRASE_STUDY', text: fullSentence })
          .then((reply) => {
            const res = reply as MessageResponse<PhraseStudyResult> | undefined;
            if (sSeq !== sentenceSeq || lSeq !== lookupSeq || view.kind !== 'results') return;
            if (res?.success) {
              view = { ...view, sentenceOffline: res.data };
              render();
            }
          })
          .catch(() => {});
      }

      void runLocalTranslationForView(lSeq, fullSentence);

      // 2. Gọi Background Service Worker phân tích ngữ cảnh bằng AI (khóa API giữ kín trong TRUSTED_CONTEXTS)
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'SENTENCE_AI_STUDY',
          sentence: fullSentence,
          ...(acceptConsent ? { acceptConsent: true } : {}),
        })) as MessageResponse<SentenceAiStudyResult> | undefined;
        if (sSeq !== sentenceSeq || lSeq !== lookupSeq || view.kind !== 'results') return;
        if (!reply || !reply.success) {
          view = {
            ...view,
            sentenceAi: {
              kind: 'error',
              errorCode: reply?.errorCode ?? 'INTERNAL',
              message: reply?.message || 'Không phân tích được câu lúc này.',
            },
          };
          render();
          return;
        }
        const data = reply.data;
        if (data.status === 'ok') {
          view = {
            ...view,
            sentenceAi: {
              kind: 'ok',
              result: data.result,
              sourceLabel: data.sourceLabel,
              cached: data.cached,
            },
          };
        } else if (data.status === 'needs_consent') {
          view = { ...view, sentenceAi: { kind: 'needs_consent', destination: data.destination } };
        } else if (data.status === 'no_key') {
          view = { ...view, sentenceAi: { kind: 'no_key' } };
        } else {
          view = { ...view, sentenceAi: { kind: 'error', errorCode: data.errorCode, message: data.message } };
        }
        render();
      } catch {
        if (sSeq !== sentenceSeq || lSeq !== lookupSeq || view.kind !== 'results') return;
        view = {
          ...view,
          sentenceAi: { kind: 'error', errorCode: 'NETWORK', message: 'Không kết nối được nền mở rộng.' },
        };
        render();
      }
    };

    const handleSwitchMode = (mode: StudyModalMode) => {
      if (view.kind !== 'results' || view.mode === mode) return;
      clearCloseGrace();
      clearAutoAiTimer();
      stickyOpen = true;
      kanjiView = null;
      view = { ...view, mode };
      render();
      if (mode === 'sentence' && view.sentenceAi.kind === 'idle') {
        void triggerSentenceStudy(false);
      }
    };

    const handleSelectKanji = async (literal: string) => {
      clearCloseGrace();
      stickyOpen = true;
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
        entryKanji = [];
        savedIds = new Set();
        view = {
          ...view,
          mode: 'phrase',
          matchedText: word,
          entries: reply.data.entries,
          phraseOffline: null,
          localTranslation: null,
        };
        render();
        const headwords = reply.data.entries.map((e) =>
          e.term.kanji.includes(e.form) ? e.form : (e.term.kanji[0] ?? e.form),
        );
        void loadEntryKanji(seq, headwords);
      } catch {
        // Giữ nguyên ngăn Kanji nếu không tra được từ ghép.
      }
    };

    const handleSaveWord = async (termId: number, payload: SaveWordPayload, vocabKey?: string) => {
      try {
        const res = (await browser.runtime.sendMessage({
          type: 'WORD_SAVE',
          ...payload,
        })) as MessageResponse<SaveWordResult> | undefined;
        if (res?.success) {
          if (termId >= 0) savedIds = new Set(savedIds).add(termId);
          if (vocabKey) savedVocabKeys = new Set(savedVocabKeys).add(vocabKey);
          render();
        }
      } catch {
        // Bỏ qua khi extension vừa tải lại.
      }
    };

    const handleAnalyzeFromPopup = (sentence: string) => {
      const trimmed = sentence.trim();
      if (!trimmed) return;
      clearAutoAiTimer();
      // Gọi ngay trong thao tác bấm để background mở Side Panel đồng bộ (FR-14).
      void browser.runtime
        .sendMessage({ type: 'GRAMMAR_OPEN', sentence: trimmed })
        .then((reply) => {
          const res = reply as MessageResponse<{ requestId: string }> | undefined;
          if (res?.success) {
            closePopup();
          }
        })
        .catch(() => {});
    };

    /** Mở Modal nổi trực tiếp từ ấn đúp (double-click) hoặc tô chuột (bôi đen từ/cụm hay cả câu). */
    const openFromSelection = async () => {
      if (!settings.enabled) return;
      const next = readPageSelection(host);
      if (!next) return;

      clearCloseGrace();
      clearAutoAiTimer();
      clearSentencePrefetchTimer();

      if (next.evaluation.kind === 'too-long') {
        stickyOpen = true;
        kanjiView = null;
        view = {
          kind: 'too-long',
          charCount: next.evaluation.charCount,
          limit: next.evaluation.limit,
          anchor: next.anchor,
        };
        render();
        return;
      }

      const selectedText = next.evaluation.text;
      const isSentenceSelection =
        next.evaluation.charCount > 16 || /[。！？!?\n]/.test(selectedText);
      const fullSentence = isSentenceSelection
        ? selectedText
        : (next.surroundingSentence || selectedText);
      const initialMode: StudyModalMode = isSentenceSelection ? 'sentence' : 'phrase';

      // Nếu đã mở sẵn đúng từ/cụm này rồi thì chỉ giữ mở & cập nhật vùng sáng tại chỗ (0 nháy).
      if (
        view.kind === 'results' &&
        view.matchedText === selectedText &&
        view.mode === initialMode
      ) {
        stickyOpen = true;
        view = {
          ...view,
          sentence: fullSentence || view.sentence,
          anchor: next.anchor,
          highlights: next.rects,
        };
        render();
        if (!view.sentenceOffline && fullSentence) {
          prefetchSentenceOffline(lookupSeq, fullSentence);
        }
        return;
      }

      const seq = ++lookupSeq;
      sentenceSeq++;
      kanjiView = null;
      entryKanji = [];
      savedIds = new Set();
      savedVocabKeys = new Set();
      stickyOpen = true;

      let entries: LookupEntry[] = [];
      if (!isSentenceSelection) {
        try {
          const lookupReply = (await browser.runtime.sendMessage({
            type: 'LOOKUP',
            text: selectedText,
          })) as MessageResponse<LookupResult> | undefined;
          if (seq !== lookupSeq) return;
          if (lookupReply?.success) entries = lookupReply.data.entries;
        } catch {
          // Tiếp tục với ghép cụm offline.
        }
      }

      view = {
        kind: 'results',
        mode: initialMode,
        matchedText: selectedText,
        sentence: fullSentence,
        entries,
        phraseOffline: null,
        localTranslation: null,
        sentenceOffline: null,
        sentenceAi: { kind: 'idle' },
        anchor: next.anchor,
        highlights: next.rects,
        vertical: false,
      };
      render();

      if (initialMode === 'phrase') {
        void loadPhraseOffline(seq, selectedText);
        if (fullSentence && fullSentence !== selectedText) {
          prefetchSentenceOffline(seq, fullSentence);
        }
        if (!entries[0] || entries[0].matchedLength < selectedText.length) {
          void runLocalTranslationForView(seq, selectedText);
        }
      } else {
        // Nạp tức thì từ vựng + chữ Hán offline của câu đã bôi đen (0 AI request).
        prefetchSentenceOffline(seq, fullSentence);
        void runLocalTranslationForView(seq, fullSentence);

        // Chờ nhịp cực ngắn 180ms rồi tự gọi AI ngữ cảnh (nếu người dùng bấm mở Side Panel ngay thì hủy để không gọi trùng).
        autoAiTimer = setTimeout(() => {
          autoAiTimer = undefined;
          if (seq === lookupSeq && view.kind === 'results' && view.mode === 'sentence') {
            void triggerSentenceStudy(false);
          }
        }, AUTO_SENTENCE_AI_DELAY_MS);
      }
    };

    const render = () => {
      if (view.kind === 'hidden' && !reactRoot) return;
      ensureShadowUi();
      reactRoot?.render(
        createElement(HoverPopup, {
          view,
          kanji: kanjiView,
          entryKanji,
          pinned,
          hasJaVoice,
          savedIds,
          savedVocabKeys,
          onSwitchMode: handleSwitchMode,
          onAcceptAiConsent: () => void triggerSentenceStudy(true),
          onRetrySentenceAi: () => void triggerSentenceStudy(false),
          onTogglePin: () => {
            pinned = !pinned;
            render();
          },
          onClose: closePopup,
          onSpeak: (text) => void speakJapanese(text),
          onSaveWord: (termId, payload, vocabKey) => void handleSaveWord(termId, payload, vocabKey),
          onSelectKanji: (literal) => void handleSelectKanji(literal),
          onBackFromKanji: () => {
            kanjiSeq++;
            kanjiView = null;
            render();
          },
          onLookupCompound: (word) => void handleLookupCompound(word),
          onAnalyzeSentence: handleAnalyzeFromPopup,
        }),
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
          void handleScan(scan, 'instant');
          return;
        }
        view = { ...view, status };
        render();
      }, 1000);
    };

    const handleScan = async (
      scan: ScanResult | null,
      source: TriggerSource,
      options: { expandPhrase?: boolean; stickyOnOpen?: boolean } = {},
    ) => {
      // Nếu người dùng đã bấm nút Ghim 📌 thủ công thì khóa cố định cho tới khi bỏ ghim hoặc bấm click đúp từ mới.
      if (pinned && !options.stickyOnOpen) return;

      if (!scan) {
        if (view.kind !== 'hidden' && !stickyOpen && !pinned) {
          if (source === 'dwell') {
            clearCloseGrace();
            closeGraceTimer = setTimeout(() => {
              closeGraceTimer = undefined;
              if (!pinned && !stickyOpen) closePopup();
            }, HOVER_BRIDGE_GRACE_MS);
          } else {
            closePopup();
          }
        }
        return;
      }

      // Nếu đang có vùng chữ do người dùng chủ động kéo bôi đen câu dài thì không để sự kiện rê chuột vô tình ghi đè, trừ khi giữ phím Shift (instant) hoặc click đúp mới.
      if (!options.stickyOnOpen && source === 'dwell' && stickyOpen) {
        const activeSel = window.getSelection();
        if (activeSel && !activeSel.isCollapsed && [...activeSel.toString().trim()].length > 16) {
          return;
        }
      }

      clearCloseGrace();
      clearAutoAiTimer();
      clearSentencePrefetchTimer();
      const seq = ++lookupSeq;
      sentenceSeq++;
      let reply: MessageResponse<LookupResult> | undefined;
      try {
        reply = (await browser.runtime.sendMessage({
          type: 'LOOKUP',
          text: scan.text,
        })) as MessageResponse<LookupResult> | undefined;
      } catch {
        return;
      }
      if (seq !== lookupSeq || (pinned && !options.stickyOnOpen)) return;

      if (!reply) return;
      if (!reply.success) {
        if (reply.errorCode === 'DICT_NOT_READY') {
          const dictStatus = await readDictionaryStatus();
          if (seq !== lookupSeq || (pinned && !options.stickyOnOpen)) return;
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
        if (view.kind !== 'hidden' && !options.stickyOnOpen && !stickyOpen && !pinned) {
          if (source === 'dwell') {
            clearCloseGrace();
            closeGraceTimer = setTimeout(() => {
              closeGraceTimer = undefined;
              if (!pinned && !stickyOpen) closePopup();
            }, HOVER_BRIDGE_GRACE_MS);
          } else {
            closePopup();
          }
        }
        return;
      }

      const spanLength =
        options.expandPhrase || source === 'dwell'
          ? expandNaturalPhraseLength(scan.text, matchedLength)
          : matchedLength;
      const matchedText = scan.text.slice(0, spanLength);
      const ranges = scan.ranges(spanLength);
      const highlights = collectRects(ranges);
      const anchor = unionRects(highlights) ?? pointRect(lastPointer.x, lastPointer.y);
      savedIds = new Set();
      savedVocabKeys = new Set();
      kanjiView = null;
      entryKanji = [];
      stickyOpen = Boolean(options.stickyOnOpen);

      const eagerFullSentence =
        options.stickyOnOpen || source === 'dwell' ? (scan.sentence() || scan.text) : scan.text;

      view = {
        kind: 'results',
        mode: 'phrase',
        matchedText,
        sentence: eagerFullSentence,
        getSentence: () => scan.sentence(),
        entries,
        phraseOffline: null,
        localTranslation: null,
        sentenceOffline: null,
        sentenceAi: { kind: 'idle' },
        anchor,
        highlights,
        vertical: isVerticalRange(ranges[0]),
      };
      render();

      if (spanLength > matchedLength) {
        void loadPhraseOffline(seq, matchedText);
      } else {
        const headwords = entries.map((e) =>
          e.term.kanji.includes(e.form) ? e.form : (e.term.kanji[0] ?? e.form),
        );
        void loadEntryKanji(seq, headwords);
      }

      if (options.stickyOnOpen || source === 'dwell') {
        if (eagerFullSentence && eagerFullSentence !== matchedText) {
          prefetchSentenceOffline(seq, eagerFullSentence);
        }
      } else {
        sentencePrefetchTimer = setTimeout(() => {
          sentencePrefetchTimer = undefined;
          if (seq !== lookupSeq || view.kind !== 'results') return;
          const resolvedSentence = scan.sentence() || scan.text;
          if (resolvedSentence && resolvedSentence !== matchedText) {
            prefetchSentenceOffline(seq, resolvedSentence);
          }
        }, INSTANT_SENTENCE_PREFETCH_DELAY_MS);
      }
    };

    const refreshSettings = async () => {
      try {
        const reply = (await browser.runtime.sendMessage({
          type: 'SETTINGS_GET',
          host: location.hostname,
        })) as MessageResponse<PageSettings> | undefined;
        if (reply?.success) settings = reply.data;
      } catch {
        // Giữ cài đặt đang có khi extension vừa tải lại.
      }
      if (!settings.enabled) {
        trigger.stop();
        closePopup();
      }
    };

    prewarmLocalTranslator();
    const trigger = createHoverTrigger(
      () => settings,
      (result, source) => void handleScan(result, source),
      (event) => Boolean(host && event.composedPath().includes(host)),
    );

    const stopVoiceWatch = subscribeJapaneseVoice((available) => {
      if (hasJaVoice === available) return;
      hasJaVoice = available;
      if (view.kind !== 'hidden') render();
    });

    ctx.addEventListener(
      document,
      'mousemove',
      (event: MouseEvent) => {
        if (!event.isTrusted) return;
        if (host && event.composedPath().includes(host)) {
          clearCloseGrace();
          return;
        }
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
        if (event.key === 'Escape' && view.kind !== 'hidden') {
          closePopup();
          return;
        }
        trigger.onKeyDown(event);
      },
      { passive: true, capture: true },
    );

    // Ấn đúp (double-click) vào bất kỳ chữ Nhật nào: ưu tiên quét chính xác từ/cụm ngay dưới mũi chuột để Chrome không tự bôi lan cả câu dài và không bao giờ bị hụt.
    ctx.addEventListener(
      document,
      'dblclick',
      (event: MouseEvent) => {
        if (!event.isTrusted || !settings.enabled || event.button !== 0) return;
        if (host && event.composedPath().includes(host)) return;
        if (isInteractivePageElement(event.target)) return;
        lastPointer = { x: event.clientX, y: event.clientY };
        trigger.stop();

        setTimeout(() => {
          const sel = readPageSelection(host);
          const selValid =
            sel &&
            sel.evaluation.kind === 'valid' &&
            sel.evaluation.charCount <= 12 &&
            !/[、。！？!?\n]/.test(sel.evaluation.text);

          if (selValid) {
            void openFromSelection();
            return;
          }

          const scan = scanAt(event.clientX, event.clientY);
          if (scan) {
            // Xóa vùng bôi xanh quá dài của trình duyệt nếu Chrome tự chọn lan quá 12 chữ tiếng Nhật không dấu cách
            if (sel) {
              window.getSelection()?.removeAllRanges();
            }
            void handleScan(scan, 'dwell', { expandPhrase: true, stickyOnOpen: true });
            return;
          }
          if (sel) {
            void openFromSelection();
          }
        }, 0);
      },
      { passive: true, capture: true },
    );

    // Tô chuột kéo rê (drag-select, detail <= 1) hoặc bấm 3 lần chọn cả câu (detail >= 3): mở thẳng Modal.
    // Nhường detail === 2 hoàn toàn cho listener `dblclick` ở trên để không bao giờ đua (race) 2 luồng.
    ctx.addEventListener(
      document,
      'mouseup',
      (event: MouseEvent) => {
        if (!event.isTrusted || event.detail === 2) return;
        if (host && event.composedPath().includes(host)) return;
        setTimeout(() => void openFromSelection(), 0);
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
        if (event.shiftKey || event.key.startsWith('Arrow')) void openFromSelection();
      },
      { passive: true, capture: true },
    );

    // Bấm chuột đơn ra ngoài vùng Modal: dừng bộ đếm hover (để không nảy Modal lên chặn cú click thứ 2 của click đúp) và đóng Modal cũ nếu đang mở.
    ctx.addEventListener(
      document,
      'mousedown',
      (event: MouseEvent) => {
        if (!event.isTrusted) return;
        if (host && event.composedPath().includes(host)) return;
        trigger.stop();
        if (event.detail >= 2) return;
        if (view.kind !== 'hidden') {
          closePopup();
        }
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(document.documentElement, 'mouseleave', trigger.onMouseLeave);
    ctx.addEventListener(
      window,
      'scroll',
      (event: Event) => {
        if (host && event.target instanceof Node && host.contains(event.target)) return;
        if (view.kind === 'hidden') return;
        if (!pinned && !stickyOpen) {
          closePopup();
        } else if (view.kind === 'results' && view.highlights.length > 0) {
          // Khi cuộn trang trong lúc Modal đang ghim/giữ mở, ẩn khung viền tọa độ cũ để khung không bị trôi lệch khỏi chữ.
          view = { ...view, highlights: [] };
          render();
        }
      },
      { passive: true, capture: true },
    );

    ctx.addEventListener(document, 'visibilitychange', () => {
      if (!document.hidden) void refreshSettings();
    });

    ctx.onInvalidated(() => {
      trigger.stop();
      stopVoiceWatch();
      clearCloseGrace();
      clearAutoAiTimer();
      clearSentencePrefetchTimer();
      translateAbort?.abort();
      reactRoot?.unmount();
      reactRoot = null;
      host?.remove();
      host = null;
    });

    void refreshSettings();
  },
});
