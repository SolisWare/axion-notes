/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { CssBaseline, Theme } from "@mui/material";
import { ThemeProvider } from "@mui/system";
import { useTranslation } from "react-i18next";
import WebNoteWindowDialog from "../../components/WebNoteWindowDialog";
import WebNoteSaveError from "../../components/WebNoteSaveError";
import WebSettingsDialog from "../../components/WebSettingsDialog";
import WebToolbar from "../../components/WebToolbar";
import NoteSelectionToolbar from "../../components/NoteSelectionToolbar";
import { AppTheme } from "../../theme/AppTheme";
import { makeStyles } from "@mui/styles";
import { AppView } from "../../App";
import Home from "./pages/Home";
import WelcomeScreen from "./pages/WelcomeScreen";
import { SystemTheme } from "../../theme/SystemTheme";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { NoteType } from "../../types/NoteType";
import { NoteAccessStatus } from "../../types/NoteAccessStatus";
import { NotesChangeEvent } from "../../types/NotesChangeEvent";
import { getRandomNoteColor } from "../../theme/NoteColors";
import { nanoid } from "nanoid";
import ConfirmationDialog from "../../components/ConfirmationDialog";
import { useNavigate } from "react-router-dom";
import { AppSettings } from "../../settings/AppSettings";
import { NoteColorPreference } from "../../settings/noteColorPreference";
import { NoteLayoutPreference } from "../../settings/NoteLayoutPreference";
import { NoteSortOrder } from "../../settings/noteSortOrder";
import { UserAgent } from "../../utils/UserAgent";
import { Formatter } from "../../utils/dt-formatter/Formatter";
import { getNotesWithPinnedNote, getNotesWithUnpinnedNote, isPinnedNote } from "../../utils/notePinning";
import { sortNotes } from "../../utils/noteSorting";

type MainWindowProps = {
  view: AppView;
  theme: SystemTheme;
  appSettings: AppSettings;
  onReady?: () => void;
  onAppSettingsChange: (settings: AppSettings) => void;
}

const useStyles = makeStyles((theme: Theme) => ({
  root: {
    minWidth: "100%",
    minHeight: "100vh",
    width: "100%",
    height: "100vh",
    zIndex: 1,
    overflow: "hidden"
  },
  app: {
    display: "flex",
    flexDirection: "column",
    height: "100%"
  },
  content: {
    flex: 1,
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto"
  },
  menu: {
    
  }
}));

function MainWindow(props: MainWindowProps) {
  const { t } = useTranslation();
  const classes = useStyles();
  const navigate = useNavigate();
  const appSettings = props.appSettings;
  const onAppSettingsChange = props.onAppSettingsChange;
  const onReady = props.onReady;
  const view = props.view;

  const [notes, setNotes] = useState<NoteType[]>([]);
  const [isDeleteAllNotesDialogOpen, setDeleteAllNotesDialogOpen] = useState(false);
  const [isDeleteSelectedNotesDialogOpen, setDeleteSelectedNotesDialogOpen] = useState(false);
  const [isSettingsDialogOpen, setSettingsDialogOpen] = useState(false);
  const [webNoteWindowNoteId, setWebNoteWindowNoteId] = useState<string | null>(null);
  const [hasLoadedNotes, setHasLoadedNotes] = useState(false);
  const [isNotesAccessLocked, setNotesAccessLocked] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set());
  const isNotesAccessLockedRef = useRef(false);
  const currentNotesSortOrder = useRef(appSettings.notesSortOrder);
  const previousNoteLayout = useRef(appSettings.noteLayout);
  const previousShowNoteTitles = useRef(appSettings.showTitles);
  const openNoteWindowNoteIds = useRef<Set<string>>(new Set());
  const draftNoteIds = useRef(new Set<string>());
    
  const isDeleteAllButtonDisabled = notes.length === 0;
  const isSelectNotesButtonDisabled = notes.length === 0 || isSelectionMode;
  const selectedNoteCount = selectedNoteIds.size;
  const appTheme = props.theme === SystemTheme.DARK ? AppTheme.DarkTheme : AppTheme.LightTheme;
  const shouldShowToolbar = !UserAgent.isElectron && view !== AppView.welcome;

  const handleAddNote = useCallback(() => {
    const noteColor = appSettings.defaultNoteColor === NoteColorPreference.AUTO
      ? getRandomNoteColor()
      : appSettings.defaultNoteColor;

    const newNote = {
      id: nanoid(),
      bgcolor: noteColor,
      isTitleHidden: !appSettings.showTitles,
      isFolded: true,
      content: "",
      createdOn: new Date(),
      lastModifiedOn: new Date()
    };

    draftNoteIds.current.add(newNote.id);
    setNotes((prevNotes) => {
      const pinnedNotes = prevNotes.filter(isPinnedNote);
      const unpinnedNotes = prevNotes.filter((note) => !isPinnedNote(note));

      return [...pinnedNotes, newNote, ...unpinnedNotes];
    });
  }, [appSettings.defaultNoteColor, appSettings.showTitles]);

  const handleNoteLayoutChange = useCallback((noteLayout: NoteLayoutPreference) => {
    onAppSettingsChange({
      ...appSettings,
      noteLayout
    });
  }, [appSettings, onAppSettingsChange]);

  const handleNoteSortOrderChange = useCallback((notesSortOrder: NoteSortOrder) => {
    onAppSettingsChange({
      ...appSettings,
      notesSortOrder
    });
  }, [appSettings, onAppSettingsChange]);

  const handleResortNotes = useCallback(() => {
    window.api.noteSort.requestSort();
  }, []);

  const handleToggleSelectAllNotes = useCallback(() => {
    setSelectedNoteIds((currentSelectedNoteIds) => {
      if (notes.length > 0 && currentSelectedNoteIds.size === notes.length) {
        return new Set();
      }

      setIsSelectionMode(true);
      return new Set(notes.map((note) => note.id));
    });
  }, [notes]);

  const clearNotesAccessState = useCallback(() => {
    isNotesAccessLockedRef.current = true;
    openNoteWindowNoteIds.current.clear();
    setNotesAccessLocked(true);
    setNotes([]);
    setSelectedNoteIds(new Set());
    setIsSelectionMode(false);
    setDeleteAllNotesDialogOpen(false);
    setDeleteSelectedNotesDialogOpen(false);
    setSettingsDialogOpen(false);
    setWebNoteWindowNoteId(null);
  }, []);

  const handleCancelNoteSelection = useCallback(() => {
    setSelectedNoteIds(new Set());
    setIsSelectionMode(false);
  }, []);

  const handleClearNoteSelection = useCallback(() => {
    setSelectedNoteIds(new Set());
  }, []);

  useEffect(() => {
    window.api.storage.getNotesWithAccessState()
      .then((state) => {
        if (state.status === NoteAccessStatus.LOCKED) {
          clearNotesAccessState();
          return;
        }

        isNotesAccessLockedRef.current = false;
        setNotesAccessLocked(false);
        setNotes(sortNotes(state.notes, currentNotesSortOrder.current));
      })
      .catch((err: Error) => {
        console.error("Unexpected error loading notes:", err.message);
      })
      .finally(() => {
        setHasLoadedNotes(true);
      });

  }, [clearNotesAccessState]);

  useEffect(() => {
    return window.api.security.onLockStateChange((lockState) => {
      if (lockState.isLocked) {
        clearNotesAccessState();
      }
    });
  }, [clearNotesAccessState]);

  useEffect(() => {
    const handlePrepareLock = () => {
      flushSync(clearNotesAccessState);
    };

    window.addEventListener("axion-notes:prepare-lock", handlePrepareLock);

    return () => {
      window.removeEventListener("axion-notes:prepare-lock", handlePrepareLock);
    };
  }, [clearNotesAccessState]);

  useEffect(() => {
    if (view === AppView.welcome || hasLoadedNotes) {
      onReady?.();
    }
  }, [hasLoadedNotes, onReady, view]);

  useEffect(() => {
    return window.api.storage.onNotesChange((event) => {
      applyNotesChange(event);
    });
  }, []);

  useEffect(() => {
    return window.api.noteWindow.onClosed((noteId) => {
      openNoteWindowNoteIds.current.delete(noteId);
    });
  }, []);

  useEffect(() => {
    if (currentNotesSortOrder.current === appSettings.notesSortOrder) {
      return;
    }

    currentNotesSortOrder.current = appSettings.notesSortOrder;
    setNotes((prevNotes) => sortNotes(prevNotes, appSettings.notesSortOrder));
  }, [appSettings.notesSortOrder]);

  useEffect(() => {
    if (previousShowNoteTitles.current === appSettings.showTitles) {
      return;
    }

    previousShowNoteTitles.current = appSettings.showTitles;
    setNotes((prevNotes) => prevNotes.map((note) => {
      const updatedNote = {
        ...note,
        isTitleHidden: !appSettings.showTitles
      };

      if (!draftNoteIds.current.has(note.id)) {
        window.api.storage.setNote(updatedNote);
      }

      return updatedNote;
    }));
  }, [appSettings.showTitles]);

  useEffect(() => {
    return window.api.noteSort.onSortRequest(() => {
      setNotes((prevNotes) => sortNotes(prevNotes, currentNotesSortOrder.current));
    });
  }, []);

  useLayoutEffect(() => {
    const offMenuNewNote = window.api.menu.onMenuNewNote(handleAddNote);
    const offMenuSetNoteLayout = window.api.menu.onMenuSetNoteLayout(handleNoteLayoutChange);
    const offMenuSetNoteSortOrder = window.api.menu.onMenuSetNoteSortOrder(handleNoteSortOrderChange);
    const offMenuResortNotes = window.api.menu.onMenuResortNotes(handleResortNotes);
    const offMenuShowWelcome = window.api.menu.onMenuShowWelcome(() => navigate(AppView.welcome));
    const offMenuSelectNote = window.api.menu.onMenuSelectNote(() => setIsSelectionMode(true));
    const offMenuSelectAllNotes = window.api.menu.onMenuSelectAllNotes(handleToggleSelectAllNotes);
    const offMenuCancelNoteSelection = window.api.menu.onMenuCancelNoteSelection(handleCancelNoteSelection);
    const offMenuDeleteAllNotes = window.api.menu.onMenuDeleteAllNotes(() => setDeleteAllNotesDialogOpen(true));

    return () => {
      offMenuNewNote();
      offMenuSetNoteLayout();
      offMenuSetNoteSortOrder();
      offMenuResortNotes();
      offMenuShowWelcome();
      offMenuSelectNote();
      offMenuSelectAllNotes();
      offMenuCancelNoteSelection();
      offMenuDeleteAllNotes();
    };
  }, [handleAddNote, handleCancelNoteSelection, handleNoteLayoutChange, handleNoteSortOrderChange, handleResortNotes, handleToggleSelectAllNotes, navigate]);

  useEffect(() => {
    window.api.menu.setDeleteAllNotesEnabled(notes.length > 0);
  }, [notes.length]);

  useEffect(() => {
    const availableNoteIds = new Set(notes.map((note) => note.id));
    for (const id of draftNoteIds.current) {
      if (!availableNoteIds.has(id)) {
        draftNoteIds.current.delete(id);
      }
    }

    if (notes.length === 0) {
      setIsSelectionMode(false);
    }

    setSelectedNoteIds((currentSelectedNoteIds) => {
      const nextSelectedNoteIds = new Set(
        [...currentSelectedNoteIds].filter((noteId) => availableNoteIds.has(noteId))
      );

      return nextSelectedNoteIds.size === currentSelectedNoteIds.size
        ? currentSelectedNoteIds
        : nextSelectedNoteIds;
    });
  }, [notes]);

  useEffect(() => {
    const hasNotes = notes.length > 0;

    if (isNotesAccessLocked) {
      window.api.menu.setNoteSelectionState({
        hasNotes: false,
        isSelectionMode: false,
        areAllNotesSelected: false
      });
      return;
    }

    window.api.menu.setNoteSelectionState({
      hasNotes,
      isSelectionMode,
      areAllNotesSelected: hasNotes && selectedNoteIds.size === notes.length
    });
  }, [isNotesAccessLocked, isSelectionMode, notes.length, selectedNoteIds]);

  useEffect(() => {
    window.api.menu.setNewNoteEnabled(props.view !== AppView.welcome);
  }, [props.view]);

  useEffect(() => {
    if (UserAgent.isElectron) {
      window.api.appWindow.setAlwaysOnTop(appSettings.keepNotesMainWindowOnTop);
    }
  }, [appSettings.keepNotesMainWindowOnTop]);

  useEffect(() => {
    if (!UserAgent.isElectron || previousNoteLayout.current === appSettings.noteLayout) {
      return;
    }

    previousNoteLayout.current = appSettings.noteLayout;
    window.api.appWindow.setLayout(appSettings.noteLayout);
  }, [appSettings.noteLayout]);
  
  function handleDeleteNote(noteId: string) {
    window.api.storage.deleteNote(noteId);
    setNotes(
      notes.filter(({ id }) => id !== noteId)
    );
  }

  function handleEnterSelectionMode() {
    setIsSelectionMode(true);
  }

  function handleSelectNoteSelection(noteId: string) {
    setIsSelectionMode(true);
    setSelectedNoteIds((currentSelectedNoteIds) => {
      const nextSelectedNoteIds = new Set(currentSelectedNoteIds);
      nextSelectedNoteIds.add(noteId);

      return nextSelectedNoteIds;
    });
  }

  function handleDeselectNoteSelection(noteId: string) {
    setSelectedNoteIds((currentSelectedNoteIds) => {
      const nextSelectedNoteIds = new Set(currentSelectedNoteIds);
      nextSelectedNoteIds.delete(noteId);

      if (nextSelectedNoteIds.size === 0) {
        setIsSelectionMode(false);
      }

      return nextSelectedNoteIds;
    });
  }

  function handleToggleNoteSelection(noteId: string) {
    setIsSelectionMode(true);
    setSelectedNoteIds((currentSelectedNoteIds) => {
      const nextSelectedNoteIds = new Set(currentSelectedNoteIds);

      if (nextSelectedNoteIds.has(noteId)) {
        nextSelectedNoteIds.delete(noteId);
      } else {
        nextSelectedNoteIds.add(noteId);
      }

      return nextSelectedNoteIds;
    });
  }

  const saveNoteOrder = useCallback((orderedNotes: NoteType[]) => {
    // Untouched drafts have no stored record, including in the encrypted manifest.
    window.api.storage.setNoteOrder(orderedNotes.map((note) => note.id).filter((id) => !draftNoteIds.current.has(id)));
  }, []);

  function handleSaveNote(note: NoteType) {
    window.api.storage.setNote(note);
    const firstSave = draftNoteIds.current.delete(note.id);
    if (firstSave && currentNotesSortOrder.current === NoteSortOrder.CUSTOM) {
      saveNoteOrder(notes);
    }
    setNotes((prevNotes) =>
      prevNotes.map((prevNote) => prevNote.id === note.id ? note : prevNote)
    );
  }

  function handleDuplicateNote(note: NoteType) {
    const now = new Date();
    const duplicatedNote = {
      ...note,
      id: nanoid(),
      pinnedOn: isPinnedNote(note) ? now : note.pinnedOn,
      pinnedFromNoteIds: undefined,
      createdOn: now,
      lastModifiedOn: now
    };

    window.api.storage.setNote(duplicatedNote);
    setNotes((prevNotes) => {
      const noteIndex = prevNotes.findIndex((prevNote) => prevNote.id === note.id);

      if (noteIndex < 0) {
        return [duplicatedNote, ...prevNotes];
      }

      const nextNotes = [...prevNotes];
      nextNotes.splice(noteIndex + 1, 0, duplicatedNote);

      if (currentNotesSortOrder.current === NoteSortOrder.CUSTOM || isPinnedNote(duplicatedNote)) {
        saveNoteOrder(nextNotes);
      }

      return nextNotes;
    });
  }

  const handleDuplicateSelectedNotes = useCallback(() => {
    if (selectedNoteIds.size === 0) {
      return;
    }

    const selectedNoteIdSet = new Set(selectedNoteIds);
    const now = new Date();

    setNotes((prevNotes) => {
      const nextNotes = prevNotes.flatMap((note) => {
        if (!selectedNoteIdSet.has(note.id)) {
          return [note];
        }

        const duplicatedNote = {
          ...note,
          id: nanoid(),
          pinnedOn: isPinnedNote(note) ? now : note.pinnedOn,
          pinnedFromNoteIds: undefined,
          createdOn: now,
          lastModifiedOn: now
        };

        window.api.storage.setNote(duplicatedNote);

        return [note, duplicatedNote];
      });

      if (currentNotesSortOrder.current === NoteSortOrder.CUSTOM || nextNotes.some((note) => selectedNoteIdSet.has(note.id) && isPinnedNote(note))) {
        saveNoteOrder(nextNotes);
      }

      return nextNotes;
    });

    setSelectedNoteIds(new Set());
    setIsSelectionMode(false);
  }, [saveNoteOrder, selectedNoteIds]);

  useEffect(() => {
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (
        props.view !== AppView.home
        || isDeleteAllNotesDialogOpen
        || isDeleteSelectedNotesDialogOpen
        || isSettingsDialogOpen
        || webNoteWindowNoteId !== null
      ) {
        return;
      }

      const isModifierPressed = window.api.os.isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      if (event.key === "Escape" && isSelectionMode) {
        event.preventDefault();

        if (selectedNoteIds.size > 0) {
          setSelectedNoteIds(new Set());
          return;
        }

        setIsSelectionMode(false);
        return;
      }

      if (!isModifierPressed || event.altKey || notes.length === 0) {
        return;
      }

      if (event.shiftKey && key === "a" && !isSelectionMode) {
        event.preventDefault();
        setIsSelectionMode(true);
        return;
      }

      if (event.shiftKey && key === "d" && isSelectionMode && selectedNoteIds.size > 0) {
        event.preventDefault();
        handleDuplicateSelectedNotes();
        return;
      }

      if (!event.shiftKey && key === "a" && isSelectionMode) {
        event.preventDefault();
        setSelectedNoteIds(new Set(notes.map((note) => note.id)));
      }
    };

    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [
    handleDuplicateSelectedNotes,
    isDeleteAllNotesDialogOpen,
    isDeleteSelectedNotesDialogOpen,
    isSelectionMode,
    isSettingsDialogOpen,
    notes,
    props.view,
    selectedNoteIds.size,
    webNoteWindowNoteId
  ]);

  function applyNotesChange(event: NotesChangeEvent) {
    if (isNotesAccessLockedRef.current) {
      return;
    }

    switch (event.type) {
      case "setNote":
        setNotes((prevNotes) => {
          const updatedNote = {
            ...event.note,
            createdOn: Formatter.toDate(event.note.createdOn),
            lastModifiedOn: Formatter.toDate(event.note.lastModifiedOn),
            pinnedOn: Formatter.toOptionalDate(event.note.pinnedOn)
          };
          const noteIndex = prevNotes.findIndex((note) => note.id === updatedNote.id);

          if (noteIndex < 0) {
            return sortNotes([...prevNotes, updatedNote], currentNotesSortOrder.current);
          }

          return prevNotes.map((note) => note.id === updatedNote.id ? updatedNote : note);
        });
        break;
      case "setNoteOrder":
        setNotes((prevNotes) => {
          // Apply the stored order without moving drafts that aren't in it.
          const byId = new Map(prevNotes.map((note) => [note.id, note]));
          const included = new Set(event.noteIds);
          const orderedNotes = [...included].map((id) => byId.get(id)).filter((note) => note !== undefined);
          let index = 0;
          return prevNotes.map((note) => included.has(note.id) ? orderedNotes[index++] : note);
        });
        break;
      case "deleteNote":
        setNotes((prevNotes) => prevNotes.filter((note) => note.id !== event.noteId));
        break;
      case "deleteAllNotes":
        setNotes([]);
        break;
    }
  }

  function handleOpenNoteWindow(noteId: string) {
    if (UserAgent.isElectron) {
      window.api.noteWindow.open(noteId, {
        offsetFromCurrentWindow: true
      });
      return;
    }

    if (openNoteWindowNoteIds.current.has(noteId)) {
      return;
    }

    openNoteWindowNoteIds.current.add(noteId);

    setWebNoteWindowNoteId(noteId);
  }

  function handleCloseWebNoteWindow() {
    if (webNoteWindowNoteId) {
      openNoteWindowNoteIds.current.delete(webNoteWindowNoteId);
    }

    setWebNoteWindowNoteId(null);
  }

  function handleOpenWebNoteWindow(noteId: string) {
    if (webNoteWindowNoteId && webNoteWindowNoteId !== noteId) {
      openNoteWindowNoteIds.current.delete(webNoteWindowNoteId);
    }

    handleOpenNoteWindow(noteId);
  }

  function applyNoteOrder(reorderNotes: (notes: NoteType[]) => NoteType[], shouldUseCustomOrder = true) {
    setNotes((prevNotes) => {
      const reorderedNotes = reorderNotes(prevNotes);

      if (reorderedNotes === prevNotes) {
        return prevNotes;
      }

      saveNoteOrder(reorderedNotes);

      if (shouldUseCustomOrder && appSettings.notesSortOrder !== NoteSortOrder.CUSTOM) {
        currentNotesSortOrder.current = NoteSortOrder.CUSTOM;
        props.onAppSettingsChange({
          ...appSettings,
          notesSortOrder: NoteSortOrder.CUSTOM
        });
      }

      return reorderedNotes;
    });
  }

  function handleToggleNotePin(note: NoteType) {
    if (isPinnedNote(note)) {
      handleUnpinNote(note);
      return;
    }

    handlePinNote(note);
  }

  function handlePinNote(note: NoteType) {
    setNotes((prevNotes) => {
      const nextNotes = getNotesWithPinnedNote(prevNotes, note);
      const pinnedNote = nextNotes.find((nextNote) => nextNote.id === note.id);

      queueMicrotask(() => {
        if (pinnedNote) {
          window.api.storage.setNote(pinnedNote);
          draftNoteIds.current.delete(pinnedNote.id);
        }
        saveNoteOrder(nextNotes);
      });

      return nextNotes;
    });
  }

  function handleUnpinNote(note: NoteType) {
    setNotes((prevNotes) => {
      const nextNotes = getNotesWithUnpinnedNote(prevNotes, note, currentNotesSortOrder.current);
      const unpinnedNote = nextNotes.find((nextNote) => nextNote.id === note.id);

      queueMicrotask(() => {
        if (unpinnedNote) {
          window.api.storage.setNote(unpinnedNote);
        }
        saveNoteOrder(nextNotes);
      });

      return nextNotes;
    });
  }

  function handleNoteReorder(activeNoteId: string, overNoteId: string) {
    if (activeNoteId === overNoteId) {
      return;
    }

    const activeNote = notes.find((note) => note.id === activeNoteId);

    applyNoteOrder((prevNotes) => {
      const activeNoteIndex = prevNotes.findIndex((note) => note.id === activeNoteId);
      const overNoteIndex = prevNotes.findIndex((note) => note.id === overNoteId);

      if (activeNoteIndex < 0 || overNoteIndex < 0) {
        return prevNotes;
      }

      const reorderedNotes = [...prevNotes];
      const [activeNote] = reorderedNotes.splice(activeNoteIndex, 1);
      const overNote = prevNotes[overNoteIndex];

      if (isPinnedNote(activeNote) === isPinnedNote(overNote)) {
        reorderedNotes.splice(overNoteIndex, 0, activeNote);
        return reorderedNotes;
      }

      if (isPinnedNote(activeNote)) {
        const firstUnpinnedNoteIndex = reorderedNotes.findIndex((note) => !isPinnedNote(note));

        reorderedNotes.splice(firstUnpinnedNoteIndex < 0 ? reorderedNotes.length : firstUnpinnedNoteIndex, 0, activeNote);
        return reorderedNotes;
      }

      const lastPinnedNoteIndex = reorderedNotes.reduce((lastIndex, note, index) => {
        return isPinnedNote(note) ? index : lastIndex;
      }, -1);

      reorderedNotes.splice(lastPinnedNoteIndex + 1, 0, activeNote);

      return reorderedNotes;
    }, activeNote ? !isPinnedNote(activeNote) : true);
  }

  function handleMoveNoteToTop(noteId: string) {
    applyNoteOrder((prevNotes) => {
      const noteIndex = prevNotes.findIndex((note) => note.id === noteId);

      if (noteIndex <= 0) {
        return prevNotes;
      }

      const reorderedNotes = [...prevNotes];
      const [note] = reorderedNotes.splice(noteIndex, 1);
      const firstSameSectionIndex = reorderedNotes.findIndex((prevNote) => isPinnedNote(prevNote) === isPinnedNote(note));

      reorderedNotes.splice(Math.max(0, firstSameSectionIndex), 0, note);

      return reorderedNotes;
    });
  }

  function handleMoveNoteToBottom(noteId: string) {
    applyNoteOrder((prevNotes) => {
      const noteIndex = prevNotes.findIndex((note) => note.id === noteId);

      if (noteIndex < 0 || noteIndex === prevNotes.length - 1) {
        return prevNotes;
      }

      const reorderedNotes = [...prevNotes];
      const [note] = reorderedNotes.splice(noteIndex, 1);
      const lastSameSectionIndex = reorderedNotes.reduce((lastIndex, prevNote, index) => {
        return isPinnedNote(prevNote) === isPinnedNote(note) ? index : lastIndex;
      }, -1);

      reorderedNotes.splice(lastSameSectionIndex + 1, 0, note);

      return reorderedNotes;
    });
  }
  
  function handleDeleteAllNotes() {
    setNotes([]);
    setDeleteAllNotesDialogOpen(false);
    setTimeout(() => {
      window.api.storage.deleteAllNotes();
    }, 500);
  }

  function handleDeleteSelectedNotes() {
    if (selectedNoteIds.size === 0) {
      return;
    }

    const selectedNoteIdSet = new Set(selectedNoteIds);

    setNotes((prevNotes) => prevNotes.filter((note) => !selectedNoteIdSet.has(note.id)));
    selectedNoteIdSet.forEach((noteId) => window.api.storage.deleteNote(noteId));
    setSelectedNoteIds(new Set());
    setIsSelectionMode(false);
    setDeleteSelectedNotesDialogOpen(false);
  }

  function handleGetStarted() {
    navigate(AppView.home);
  }

  function handleNeverShowAgainChange(event: React.ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...appSettings,
      showWelcomeScreenOnLaunch: !event.target.checked
    });
  };

  function handleMainWindowContextMenu(event: React.MouseEvent) {
    if (UserAgent.isElectron && !event.defaultPrevented) {
      event.preventDefault();
    }
  }
  
  let page = <></>;
  switch (props.view) {
    case AppView.welcome:
      page = <WelcomeScreen theme={props.theme} neverShowAgain={!appSettings.showWelcomeScreenOnLaunch} onGetStarted={handleGetStarted}
                            onNeverShowAgainChange={handleNeverShowAgainChange} />
      break;
    case AppView.home:
      page = <Home theme={props.theme} notes={notes} hasLoadedNotes={hasLoadedNotes} isLocked={isNotesAccessLocked} dateFormat={appSettings.dateFormat} timeFormat={appSettings.timeFormat} noteFont={appSettings.noteFont}
                   titleFont={appSettings.titleFont}
                   contentFontSize={appSettings.contentFontSize} titleFontSize={appSettings.titleFontSize}
                   richTextEditorEnabled={appSettings.richTextEditorEnabled}
                   noteLayout={appSettings.noteLayout} noteSize={appSettings.noteSize} showTitles={appSettings.showTitles} showNoteFooters={appSettings.showNoteFooters}
                   showFloatingFormatToolbar={appSettings.showFloatingFormatToolbar} dragAndDropSortingEnabled={appSettings.dragAndDropSortingEnabled} handleDeleteNoteButton={handleDeleteNote} handleDuplicateNote={handleDuplicateNote}
                   handleOpenNoteWindow={handleOpenNoteWindow} handleMoveNoteToBottom={handleMoveNoteToBottom} handleMoveNoteToTop={handleMoveNoteToTop}
                   handleNoteSave={handleSaveNote} handleNoteReorder={handleNoteReorder} handleToggleNotePin={handleToggleNotePin}
                   isSelectionMode={isSelectionMode} selectedNoteIds={selectedNoteIds} onEnterSelectionMode={handleEnterSelectionMode}
                   onSelectNoteSelection={handleSelectNoteSelection} onDeselectNoteSelection={handleDeselectNoteSelection}
                   onToggleNoteSelection={handleToggleNoteSelection} />
      break;
    default:
      page = <Home theme={props.theme} notes={notes} hasLoadedNotes={hasLoadedNotes} isLocked={isNotesAccessLocked} dateFormat={appSettings.dateFormat} timeFormat={appSettings.timeFormat} noteFont={appSettings.noteFont}
                   titleFont={appSettings.titleFont}
                   contentFontSize={appSettings.contentFontSize} titleFontSize={appSettings.titleFontSize}
                   richTextEditorEnabled={appSettings.richTextEditorEnabled}
                   noteLayout={appSettings.noteLayout} noteSize={appSettings.noteSize} showTitles={appSettings.showTitles} showNoteFooters={appSettings.showNoteFooters}
                   showFloatingFormatToolbar={appSettings.showFloatingFormatToolbar} dragAndDropSortingEnabled={appSettings.dragAndDropSortingEnabled} handleDeleteNoteButton={handleDeleteNote} handleDuplicateNote={handleDuplicateNote}
                   handleOpenNoteWindow={handleOpenNoteWindow} handleMoveNoteToBottom={handleMoveNoteToBottom} handleMoveNoteToTop={handleMoveNoteToTop}
                   handleNoteSave={handleSaveNote} handleNoteReorder={handleNoteReorder} handleToggleNotePin={handleToggleNotePin}
                   isSelectionMode={isSelectionMode} selectedNoteIds={selectedNoteIds} onEnterSelectionMode={handleEnterSelectionMode}
                   onSelectNoteSelection={handleSelectNoteSelection} onDeselectNoteSelection={handleDeselectNoteSelection}
                   onToggleNoteSelection={handleToggleNoteSelection} />
  }
  
  return (
    <ThemeProvider theme={appTheme}>
      <div
        className={classes.root}
        style={{ backgroundColor: appTheme.palette.background.default }}
        onContextMenu={handleMainWindowContextMenu}
      >
        <CssBaseline/>
        <ConfirmationDialog theme={props.theme}
                            open={isDeleteAllNotesDialogOpen}
                            title={t("deleteAllNotesHeading")}
                            message={t("deleteAllNotesWarning")}
                            confirmLabel={t("deleteAll")}
                            onConfirm={handleDeleteAllNotes}
                            onCancel={() => setDeleteAllNotesDialogOpen(false)} />
        <ConfirmationDialog theme={props.theme}
                            open={isDeleteSelectedNotesDialogOpen}
                            title={t("deleteSelectedNotes")}
                            message={t("deleteSelectedNotesWarning")}
                            confirmLabel={t("delete")}
                            onConfirm={handleDeleteSelectedNotes}
                            onCancel={() => setDeleteSelectedNotesDialogOpen(false)} />
        <WebSettingsDialog theme={props.theme}
                           appSettings={appSettings}
                           open={isSettingsDialogOpen}
                           onClose={() => setSettingsDialogOpen(false)}
                           onAppSettingsChange={props.onAppSettingsChange} />
        {!UserAgent.isElectron && webNoteWindowNoteId === null && <WebNoteSaveError isSelectionMode={isSelectionMode} />}
        {!UserAgent.isElectron && (
          <WebNoteWindowDialog
            theme={props.theme}
            appSettings={appSettings}
            noteId={webNoteWindowNoteId}
            open={webNoteWindowNoteId !== null}
            onClose={handleCloseWebNoteWindow}
            onOpenNote={handleOpenWebNoteWindow}
          />
        )}
        <nav className={classes.menu}>
          {/* In-app menu goes here. */}
        </nav>
        <div className={classes.app}>
          {shouldShowToolbar &&
            <WebToolbar theme={props.theme} title="Axion Notes" handleAddNoteButton={handleAddNote}
                        isDeleteAllButtonDisabled={isDeleteAllButtonDisabled}
                        isSelectNotesButtonDisabled={isSelectNotesButtonDisabled}
                        handleSelectNotesButton={() => setIsSelectionMode(true)}
                        handleDeleteAllNotesButton={() => setDeleteAllNotesDialogOpen(true)}
                        handleSettingsButton={() => setSettingsDialogOpen(true)} />
          }
          <main className={classes.content}>
            { page }
          </main>
          {isSelectionMode && (
            <NoteSelectionToolbar
              theme={props.theme}
              selectedCount={selectedNoteCount}
              onDeleteSelectedNotes={() => setDeleteSelectedNotesDialogOpen(true)}
              onDuplicateSelectedNotes={handleDuplicateSelectedNotes}
              onClearSelection={handleClearNoteSelection}
              onCancelSelection={handleCancelNoteSelection}
            />
          )}
        </div>
      </div>
    </ThemeProvider>
  );
}

export default MainWindow;
