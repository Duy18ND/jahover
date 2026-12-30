import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  AI_CONFIG_STORAGE_KEY,
  DEFAULT_AI_CONFIG,
  normalizeAIConfig,
  type AIConfig,
} from '../../core/aiConfig.ts';
import { findTerms, getKanjiBatch, isDictionaryReady, saveWord } from '../../core/db/query.ts';
import { createDb } from '../../core/db/schema.ts';
import {
  extractUniqueKanji,
  scanSentenceVocabularyOffline,
  type StudyVocabItem,
} from '../../core/japanese/study.ts';
import type { SaveWordPayload } from '../../core/messages.ts';
import type { KanjiRecord } from '../../tools/data-pipeline/types.ts';
import { speakJapanese, subscribeJapaneseVoice } from '../content/speech.ts';
import {
  createSidePanelController,
  type SidePanelController,
  type SidePanelState,
} from './controller.ts';
import { SidePanelView } from './SidePanelView.tsx';

const db = createDb();

function applyThemePreference(rawSettings: unknown): void {
  const theme =
    typeof rawSettings === 'object' && rawSettings !== null
      ? (rawSettings as Record<string, unknown>).theme
      : undefined;
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

async function resolveCurrentWindowId(): Promise<number | undefined> {
  try {
    const current = await browser.windows.getCurrent();
    if (typeof current?.id === 'number') return current.id;
  } catch {
    // Fallback sang tabs.query nếu trình duyệt không trả về window.id.
  }
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab?.windowId;
  } catch {
    return undefined;
  }
}

export function SidePanelApp() {
  const [state, setState] = useState<SidePanelState>({ status: 'idle' });
  const [config, setConfig] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [hasJaVoice, setHasJaVoice] = useState(false);
  const [sentenceKanji, setSentenceKanji] = useState<KanjiRecord[]>([]);
  const [offlineVocab, setOfflineVocab] = useState<StudyVocabItem[]>([]);
  const [savedVocabKeys, setSavedVocabKeys] = useState<ReadonlySet<string>>(() => new Set());
  const controllerRef = useRef<SidePanelController | null>(null);

  const activeSentence = state.status !== 'idle' ? state.sentence : '';

  useEffect(() => subscribeJapaneseVoice(setHasJaVoice), []);

  // Tra tức thì Chữ Hán + Từ vựng offline ngay khi câu cần phân tích đổi (0 ms chờ AI).
  useEffect(() => {
    let cancelled = false;
    setSavedVocabKeys(new Set());

    if (!activeSentence.trim()) {
      setSentenceKanji([]);
      setOfflineVocab([]);
      return;
    }

    void (async () => {
      try {
        if (!(await isDictionaryReady(db))) return;
        const literals = extractUniqueKanji(activeSentence);
        const kanjiRecords = await getKanjiBatch(db, literals);
        if (cancelled) return;
        setSentenceKanji(kanjiRecords);

        const kanjiMap = new Map(kanjiRecords.map((k) => [k.literal, k]));
        const vocab = await scanSentenceVocabularyOffline(
          activeSentence,
          (forms) => findTerms(db, forms),
          kanjiMap,
        );
        if (!cancelled) setOfflineVocab(vocab);
      } catch {
        // Không để lỗi đọc IndexedDB cản trở luồng hiển thị AI.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSentence]);

  useEffect(() => {
    let active = true;
    let controller: SidePanelController | null = null;

    const onLocalStorageChanged = (changes: Record<string, { newValue?: unknown }>) => {
      if (AI_CONFIG_STORAGE_KEY in changes) {
        const next = normalizeAIConfig(changes[AI_CONFIG_STORAGE_KEY]?.newValue);
        setConfig(next);
        controller?.updateConfig(next);
      }
      if ('settings' in changes) {
        applyThemePreference(changes.settings?.newValue);
      }
    };

    browser.storage.local.onChanged.addListener(onLocalStorageChanged);

    void (async () => {
      const [windowId, stored] = await Promise.all([
        resolveCurrentWindowId(),
        browser.storage.local.get([AI_CONFIG_STORAGE_KEY, 'settings']),
      ]);
      if (!active) return;

      const initialConfig = normalizeAIConfig(stored[AI_CONFIG_STORAGE_KEY]);
      setConfig(initialConfig);
      applyThemePreference(stored.settings);

      if (windowId === undefined) return;
      controller = createSidePanelController({
        db,
        windowId,
        store: browser.storage.session,
        initialConfig,
        saveConfig: async (next) => {
          setConfig(next);
          await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: next });
        },
        onState: setState,
      });
      controllerRef.current = controller;
    })();

    return () => {
      active = false;
      browser.storage.local.onChanged.removeListener(onLocalStorageChanged);
      controller?.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handleSaveVocab = async (payload: SaveWordPayload) => {
    try {
      await saveWord(db, payload);
      setSavedVocabKeys((prev) => new Set(prev).add(`${payload.term}|${payload.reading}`));
    } catch {
      // Bỏ qua nếu IndexedDB đang bận.
    }
  };

  return (
    <SidePanelView
      state={state}
      config={config}
      hasJaVoice={hasJaVoice}
      sentenceKanji={sentenceKanji}
      offlineVocab={offlineVocab}
      savedVocabKeys={savedVocabKeys}
      onSpeak={(text) => void speakJapanese(text)}
      onSaveVocab={(payload) => void handleSaveVocab(payload)}
      onAcceptPrivacy={() => void controllerRef.current?.acceptPrivacy()}
      onCancel={() => controllerRef.current?.cancelByUser()}
      onRetry={() => controllerRef.current?.retry()}
      onReanalyze={() => void controllerRef.current?.reanalyze()}
      onDismissAborted={() => controllerRef.current?.dismissAborted()}
      onOpenSettings={() => void browser.runtime.openOptionsPage()}
    />
  );
}
