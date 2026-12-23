/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import i18n from './i18n/i18n';
import './index.css';
import App from './App';
import BlockingProgressDialog from './components/BlockingProgressDialog';
import { resolveSystemTheme } from './theme/SystemTheme';
import { UserAgent } from './utils/UserAgent';
import { installBrowserApi } from './browser/browserApi';

const shutdownWindow = UserAgent.isElectron && !window.api && /^#\/shutdown\/(quit|restart)$/.test(window.location.hash);
if (!shutdownWindow) {
  installBrowserApi();
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    {shutdownWindow ? (
      <BlockingProgressDialog
        open
        theme={resolveSystemTheme(window.matchMedia("(prefers-color-scheme: dark)").matches)}
        title={i18n.t("savingChanges")}
        status={i18n.t(window.location.hash.endsWith("/restart") ? "savingBeforeRestart" : "savingBeforeQuit")}
      />
    ) : <App />}
  </React.StrictMode>
);
