/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import './App.css';
import i18n from './i18n/i18n';
import { BrowserRouter, HashRouter, Routes, Route as WebRoute } from "react-router-dom";
import MainWindow from './views/MainWindow/MainWindow';
import NoteWindow from './views/NoteWindow/NoteWindow';
import LicenseWindow from './views/LicenseWindow/LicenseWindow';
import SettingsWindow from './views/SettingsWindow/SettingsWindow';
import { UserAgent } from './utils/UserAgent';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SystemTheme } from './theme/SystemTheme';
import { AppSettings } from './settings/AppSettings';
import { defaultAppSettings } from './settings/defaultSettings';
import { resolveAppThemePreference } from './settings/AppThemePreference';
import { MenuEditSelectionState } from './types/MenuEditSelectionState';
import { getInactiveRichTextFormatState } from './types/RichTextFormatState';
import { resolvePreferredSupportedLanguageCode } from './i18n/languageConfig';
import { resolvePreferredDateFormat } from './utils/dt-formatter/dateFormatConfig';
import { resolvePreferredTimeFormat } from './utils/dt-formatter/timeFormatConfig';
import AppToast from './components/AppToast';
import BlockingProgressDialog from './components/BlockingProgressDialog';
import LockScreen from './views/MainWindow/pages/LockScreen';
import { ElectronWindowId } from './types/ElectronWindowId';
import { getNotesResortedMessage } from './settings/noteSortOrder';

export enum AppView {
  home = "/home",
  welcome = "/welcome",
  lock = "/lock",
  license = "/license"
}

function getElectronWindowId(): ElectronWindowId {
  const [windowId] = window.location.hash.slice(2).split("/");

  switch (windowId?.toLowerCase()) {
    case ElectronWindowId.LICENSE:
      return ElectronWindowId.LICENSE;
    case ElectronWindowId.NOTE:
      return ElectronWindowId.NOTE;
    case ElectronWindowId.SETTINGS:
      return ElectronWindowId.SETTINGS;
    default:
      return ElectronWindowId.MAIN;
  }
}

function hasElectronWindowRoute(): boolean {
  return window.location.hash.startsWith("#/");
}

function getPreferredBrowserLanguage(): readonly string[] {
  return navigator.languages.length > 0 ? navigator.languages : [navigator.language];
}

function getInitialAppSettings(settings: AppSettings | undefined): AppSettings {
  if (settings) {
    return {
      ...defaultAppSettings,
      ...settings
    };
  }

  const preferredBrowserLanguages = getPreferredBrowserLanguage();

  return {
    ...defaultAppSettings,
    dateFormat: resolvePreferredDateFormat(preferredBrowserLanguages),
    language: resolvePreferredSupportedLanguageCode(preferredBrowserLanguages),
    timeFormat: resolvePreferredTimeFormat(preferredBrowserLanguages)
  };
}

function App() {
  const [systemTheme, setSystemTheme] = useState<SystemTheme>(SystemTheme.LIGHT);
  const [appSettings, setAppSettings] = useState<AppSettings>(defaultAppSettings);
  const [hasLoadedAppSettings, setHasLoadedAppSettings] = useState(false);
  const [startupMainWindowPage, setStartupMainWindowPage] = useState<AppView>(AppView.welcome);
  const [toastMessage, setToastMessage] = useState("");
  const [securingNotes, setSecuringNotes] = useState(false);
  const [shutdown, setShutdown] = useState<"quit" | "restart" | null>(null);
  const hasSignaledMainWindowReady = useRef(false);
  const settingsBroadcastChannel = useRef<BroadcastChannel | undefined>();
  const currentMenuEditSelectionState = useRef<MenuEditSelectionState>({
    hasSelection: false,
    hasEditableSelection: false
  });
  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);
  const handleToastClose = useCallback(() => {
    setToastMessage("");
  }, []);

  const effectiveTheme = resolveAppThemePreference(appSettings.theme, systemTheme);
  const startupMainWindowElement = startupMainWindowPage === AppView.lock
    ? <LockScreen theme={effectiveTheme} onReady={handleMainWindowReady} />
    : <MainWindow view={startupMainWindowPage} theme={effectiveTheme} appSettings={appSettings} onReady={handleMainWindowReady} onAppSettingsChange={handleAppSettingsChange} />;
  const electronWindowId = getElectronWindowId();

  function handleAppSettingsChange(settings: AppSettings) {
    if (!UserAgent.isElectron && settings.language !== appSettings.language) {
      i18n.changeLanguage(settings.language);
    }

    setAppSettings(settings);
    window.api.settings.setSettings(settings);
    settingsBroadcastChannel.current?.postMessage(settings);
  }

  function handleMainWindowReady() {
    if (!UserAgent.isElectron || hasSignaledMainWindowReady.current) {
      return;
    }

    hasSignaledMainWindowReady.current = true;
    window.api.appWindow.readyToShow();
  }

  useEffect(() => {
    Promise.all([
      window.api.settings.getSettings(),
      UserAgent.isElectron
        ? window.api.security.getLockState()
        : Promise.resolve(undefined)
    ])
      .then(([settings, lockState]) => {
        const loadedSettings = getInitialAppSettings(settings);

        i18n.changeLanguage(loadedSettings.language);
        setAppSettings(loadedSettings);
        if (!settings) {
          window.api.settings.setSettings(loadedSettings);
        }
        setStartupMainWindowPage(lockState?.isLocked ? AppView.lock : loadedSettings.showWelcomeScreenOnLaunch ? AppView.welcome : AppView.home);
        setHasLoadedAppSettings(true);
      })
      .catch((err: Error) => {
        console.error('Failed to load app settings:', err.message);
        setHasLoadedAppSettings(true);
      });

    return window.api.systemTheme.onThemeChange(setSystemTheme);
  }, []);

  useEffect(() => {
    if (!UserAgent.isElectron) {
      return;
    }

    const isNoteCopyTarget = (target: EventTarget | null): boolean => {
      const copyTarget = target instanceof Element ? target : document.activeElement;

      return copyTarget instanceof Element && copyTarget.closest("[data-note-copy-source]") !== null;
    };

    const trackNoteCopy = () => queueMicrotask(() => window.api.clipboard.trackNoteCopy());
    const handleNoteCopy = (event: ClipboardEvent) => {
      if (!isNoteCopyTarget(event.target)) {
        return;
      }

      trackNoteCopy();
    };
    const handleNoteCopyShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented
          || !(event.ctrlKey || event.metaKey)
          || event.key.toLowerCase() !== "c"
          || !isNoteCopyTarget(event.target)) {
        return;
      }

      trackNoteCopy();
    };

    document.addEventListener("copy", handleNoteCopy);
    document.addEventListener("keydown", handleNoteCopyShortcut);

    return () => {
      document.removeEventListener("copy", handleNoteCopy);
      document.removeEventListener("keydown", handleNoteCopyShortcut);
    };
  }, []);

  useEffect(() => {
    return window.api.settings.onSettingsChange(setAppSettings);
  }, []);

  useEffect(() => {
    if (!UserAgent.isElectron || appSettings.richTextEditorEnabled) {
      return;
    }

    window.api.menu.setRichTextFormatState(getInactiveRichTextFormatState());
  }, [appSettings.richTextEditorEnabled]);

  useEffect(() => {
    if (!UserAgent.isElectron) {
      return;
    }

    const unsubscribeShutdown = window.api.appWindow.onShutdownProgress(setShutdown);
    const unsubscribeProgress = window.api.security.onSecureLockProgress(setSecuringNotes);
    const unsubscribeComplete = window.api.security.onSecureLockComplete(() => {
      showToast(i18n.t("decryptedNotesCleared"));
    });
    return () => {
      unsubscribeShutdown();
      unsubscribeProgress();
      unsubscribeComplete();
    };
  }, [showToast]);

  useEffect(() => {
    if (!UserAgent.isElectron) {
      return;
    }

    return window.api.noteSort.onSortApplied(() => {
      showToast(getNotesResortedMessage(i18n.t, appSettings.notesSortOrder));
    });
  }, [appSettings.notesSortOrder, showToast]);

  useEffect(() => {
    const channel = new BroadcastChannel("solisware.axion-notes.app-settings");
    settingsBroadcastChannel.current = channel;
    channel.onmessage = (event: MessageEvent<AppSettings>) => {
      setAppSettings(event.data);
    };

    return () => {
      settingsBroadcastChannel.current = undefined;
      channel.close();
    };
  }, []);

  useEffect(() => {
    if (!UserAgent.isElectron) {
      return;
    }

    function getTextInputSelectionState(element: Element | null): MenuEditSelectionState | null {
      if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
        return null;
      }

      const selectionStart = element.selectionStart ?? 0;
      const selectionEnd = element.selectionEnd ?? 0;
      const hasSelection = selectionEnd > selectionStart;
      const hasEditableSelection = hasSelection && !element.disabled && !element.readOnly;

      return { hasSelection, hasEditableSelection };
    }

    function getDocumentSelectionState(): MenuEditSelectionState {
      const textInputSelectionState = getTextInputSelectionState(document.activeElement);

      if (textInputSelectionState) {
        return textInputSelectionState;
      }

      const selection = document.getSelection();
      const hasSelection = (selection?.toString().length ?? 0) > 0;
      const activeElement = document.activeElement;
      const hasEditableSelection = hasSelection && activeElement instanceof HTMLElement && activeElement.isContentEditable;

      return { hasSelection, hasEditableSelection };
    }

    function updateEditSelectionState() {
      const nextState = getDocumentSelectionState();
      const currentState = currentMenuEditSelectionState.current;

      if (
        currentState.hasSelection === nextState.hasSelection &&
        currentState.hasEditableSelection === nextState.hasEditableSelection
      ) {
        window.api.menu.setEditSelectionState(nextState);
        return;
      }

      currentMenuEditSelectionState.current = nextState;
      window.api.menu.setEditSelectionState(nextState);
    }

    function scheduleEditSelectionStateUpdate() {
      window.setTimeout(updateEditSelectionState, 0);
    }

    updateEditSelectionState();

    document.addEventListener("selectionchange", scheduleEditSelectionStateUpdate);
    window.addEventListener("focus", scheduleEditSelectionStateUpdate);
    window.addEventListener("keyup", scheduleEditSelectionStateUpdate);
    window.addEventListener("mouseup", scheduleEditSelectionStateUpdate);
    window.addEventListener("pointerup", scheduleEditSelectionStateUpdate);
    const clipboardRefreshInterval = window.setInterval(updateEditSelectionState, 1000);

    return () => {
      document.removeEventListener("selectionchange", scheduleEditSelectionStateUpdate);
      window.removeEventListener("focus", scheduleEditSelectionStateUpdate);
      window.removeEventListener("keyup", scheduleEditSelectionStateUpdate);
      window.removeEventListener("mouseup", scheduleEditSelectionStateUpdate);
      window.removeEventListener("pointerup", scheduleEditSelectionStateUpdate);
      window.clearInterval(clipboardRefreshInterval);
    };
  }, []);

  if (!hasLoadedAppSettings) {
    // TODO: Splash screen: loading placeholder with a spinner. 
    return <></>;
  }

  return (
    <div className="App"> 
      <AppToast message={toastMessage} open={Boolean(toastMessage)} theme={effectiveTheme} onClose={handleToastClose} />
      {(shutdown || securingNotes) && (
        <BlockingProgressDialog
          open
          title={i18n.t(shutdown ? "savingChanges" : "securingNotes")}
          status={i18n.t(shutdown === "restart" ? "savingBeforeRestart" : shutdown ? "savingBeforeQuit" : "secureLockSavingChanges")}
          theme={effectiveTheme}
        />
      )}
      { UserAgent.isElectron ?
        /* Router for an Electron "native" app */
        <HashRouter basename={hasElectronWindowRoute() ? `/${electronWindowId}` : undefined}>
          <Routes>
            {electronWindowId === ElectronWindowId.MAIN && (
              <>
                <WebRoute path={AppView.home} element={
                  <MainWindow view={AppView.home} theme={effectiveTheme} appSettings={appSettings} onReady={handleMainWindowReady} onAppSettingsChange={handleAppSettingsChange} />
                } />
                <WebRoute path={AppView.welcome} element={
                  <MainWindow view={AppView.welcome} theme={effectiveTheme} appSettings={appSettings} onReady={handleMainWindowReady} onAppSettingsChange={handleAppSettingsChange} />
                } />
                <WebRoute path={AppView.lock} element={
                  <LockScreen theme={effectiveTheme} onReady={handleMainWindowReady} />
                } />
                <WebRoute path="/" element={
                  startupMainWindowElement
                } />
              </>
            )}
            {electronWindowId === ElectronWindowId.LICENSE && <WebRoute path="/" element={
              <LicenseWindow theme={effectiveTheme} />} />
            }
            {electronWindowId === ElectronWindowId.NOTE && <WebRoute path="/" element={
              <NoteWindow theme={effectiveTheme} appSettings={appSettings} />} />
            }
            {electronWindowId === ElectronWindowId.SETTINGS && <WebRoute path="/" element={
              <SettingsWindow theme={effectiveTheme} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
            } />}
          </Routes>
        </HashRouter>
        :
        /* Router for a React web app */
        <BrowserRouter>
          <Routes>
            <WebRoute path={AppView.home} element={
              <MainWindow view={AppView.home} theme={effectiveTheme} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
            } />
            <WebRoute path={AppView.welcome} element={
              <MainWindow view={AppView.welcome} theme={effectiveTheme} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
            } />
            <WebRoute path={AppView.license} element={
              <LicenseWindow theme={effectiveTheme} />
            } />
            <WebRoute path="/" element={
              <MainWindow view={startupMainWindowPage} theme={effectiveTheme} appSettings={appSettings} onAppSettingsChange={handleAppSettingsChange} />
            } />
          </Routes>
        </BrowserRouter>
      }
    </div>
  );
}

export default App;
