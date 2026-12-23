/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { Divider } from "@mui/material";
import { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RichTextFormatAction, RichTextFormatCommand } from "../types/RichTextFormatCommand";
import { RichTextFormatState } from "../types/RichTextFormatState";
import { NOTE_FONT_CATEGORIES, NOTE_FONT_OPTIONS, NoteFontPreference } from "../settings/NoteFontPreference";
import { DEFAULT_NOTE_CONTENT_FONT_SIZE, NOTE_CONTENT_FONT_SIZE_OPTIONS } from "../settings/NoteFontSize";
import { getAppColors } from "../theme/AppColors";
import { NoteColorKey, NoteColors } from "../theme/NoteColors";
import { SystemTheme } from "../theme/SystemTheme";
import { withEllipsis } from "../utils/text";
import styles from "./NoteContextMenu.module.css";

export type NoteContextMenuPosition = {
  mouseX: number;
  mouseY: number;
};

type NoteContextMenuProps = {
  theme: SystemTheme;
  position: NoteContextMenuPosition;
  selectedColor: NoteColorKey;
  isTitleHidden: boolean;
  isPinned: boolean;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  isFolded?: boolean;
  onDeleteNote: () => void;
  onCloseWindow?: () => void;
  onDuplicateNote: () => void;
  onOpenNoteWindow?: () => void;
  onTogglePin?: () => void;
  onSelectNote?: () => void;
  onToggleFold?: () => void;
  onFormatAction?: (command: RichTextFormatAction) => void;
  formatState?: RichTextFormatState;
  onMoveNoteToBottom: () => void;
  onMoveNoteToTop: () => void;
  onNoteColorChange: (colorKey: NoteColorKey) => void;
  onToggleTitleVisibility: () => void;
  showMoveActions?: boolean;
  showFormatActions?: boolean;
  showTitleVisibilityAction?: boolean;
};

const MENU_VIEWPORT_MARGIN = 8;
const SUBMENU_HORIZONTAL_OVERLAP = 4;
const SUBMENU_VERTICAL_OVERLAP = 7;
const SUBMENU_AIM_DELAY_MS = 320;

type SubmenuId = "format" | "fontSize" | "font";

type PointerPosition = {
  x: number;
  y: number;
};

type SubmenuPointerPath = {
  previous: PointerPosition;
  current: PointerPosition;
};

type SubmenuAim = {
  menuItemRect: DOMRect;
  submenuRect: DOMRect;
  opensLeft: boolean;
};

function updateSubmenuDirection(event: { currentTarget: HTMLDivElement }): SubmenuAim | null {
  const menuItem = event.currentTarget;
  const submenu = menuItem.querySelector(`:scope > .${styles.noteContextMenuSubmenu}`) as HTMLDivElement | null;

  if (!submenu) {
    return null;
  }

  const menuItemRect = menuItem.getBoundingClientRect();
  const previousDisplay = submenu.style.display;
  const previousPointerEvents = submenu.style.pointerEvents;
  const previousVisibility = submenu.style.visibility;

  submenu.style.display = "block";
  submenu.style.pointerEvents = "none";
  submenu.style.visibility = "hidden";
  submenu.style.right = "auto";
  submenu.style.bottom = "auto";

  const submenuRect = submenu.getBoundingClientRect();
  const spaceToLeft = menuItemRect.left + SUBMENU_HORIZONTAL_OVERLAP - MENU_VIEWPORT_MARGIN;
  const spaceToRight = window.innerWidth - menuItemRect.right + SUBMENU_HORIZONTAL_OVERLAP - MENU_VIEWPORT_MARGIN;
  const spaceAbove = menuItemRect.bottom + SUBMENU_VERTICAL_OVERLAP - MENU_VIEWPORT_MARGIN;
  const spaceBelow = window.innerHeight - menuItemRect.top + SUBMENU_VERTICAL_OVERLAP - MENU_VIEWPORT_MARGIN;
  const shouldOpenLeft = submenuRect.width > spaceToRight && spaceToLeft > spaceToRight;
  const shouldOpenUp = submenuRect.height > spaceBelow && spaceAbove > spaceBelow;
  const preferredLeft = shouldOpenLeft
    ? menuItemRect.left + SUBMENU_HORIZONTAL_OVERLAP - submenuRect.width
    : menuItemRect.right - SUBMENU_HORIZONTAL_OVERLAP;
  const preferredTop = shouldOpenUp
    ? menuItemRect.bottom + SUBMENU_VERTICAL_OVERLAP - submenuRect.height
    : menuItemRect.top - SUBMENU_VERTICAL_OVERLAP;
  const left = Math.max(
    MENU_VIEWPORT_MARGIN,
    Math.min(preferredLeft, window.innerWidth - submenuRect.width - MENU_VIEWPORT_MARGIN)
  );
  const top = Math.max(
    MENU_VIEWPORT_MARGIN,
    Math.min(preferredTop, window.innerHeight - submenuRect.height - MENU_VIEWPORT_MARGIN)
  );

  menuItem.dataset.submenuOpensLeft = shouldOpenLeft ? "true" : "false";
  submenu.style.left = `${left}px`;
  submenu.style.top = `${top}px`;

  const positionedSubmenuRect = submenu.getBoundingClientRect();

  submenu.style.display = previousDisplay;
  submenu.style.pointerEvents = previousPointerEvents;
  submenu.style.visibility = previousVisibility;

  return {
    menuItemRect,
    submenuRect: positionedSubmenuRect,
    opensLeft: shouldOpenLeft
  };
}

function getTriangleArea(a: PointerPosition, b: PointerPosition, c: PointerPosition) {
  return Math.abs((a.x * (b.y - c.y)) + (b.x * (c.y - a.y)) + (c.x * (a.y - b.y))) / 2;
}

function isPointInTriangle(point: PointerPosition, a: PointerPosition, b: PointerPosition, c: PointerPosition) {
  const totalArea = getTriangleArea(a, b, c);
  const area1 = getTriangleArea(point, b, c);
  const area2 = getTriangleArea(a, point, c);
  const area3 = getTriangleArea(a, b, point);

  return Math.abs(totalArea - (area1 + area2 + area3)) < 0.5;
}

function isPointerMovingTowardSubmenu(path: SubmenuPointerPath, aim: SubmenuAim) {
  const submenuEdgeX = aim.opensLeft ? aim.submenuRect.right : aim.submenuRect.left;
  const isMovingHorizontallyTowardSubmenu = aim.opensLeft
    ? path.current.x < path.previous.x
    : path.current.x > path.previous.x;

  if (!isMovingHorizontallyTowardSubmenu) {
    return false;
  }

  return isPointInTriangle(
    path.current,
    path.previous,
    {
      x: submenuEdgeX,
      y: aim.submenuRect.top - 12
    },
    {
      x: submenuEdgeX,
      y: aim.submenuRect.bottom + 12
    }
  );
}

function NoteContextMenu(props: NoteContextMenuProps) {
  const { t } = useTranslation();
  const appColors = getAppColors(props.theme);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const submenuCloseTimersRef = useRef<Partial<Record<SubmenuId, number>>>({});
  const submenuAimsRef = useRef<Partial<Record<SubmenuId, SubmenuAim>>>({});
  const pointerPathRef = useRef<SubmenuPointerPath>({
    previous: { x: props.position.mouseX, y: props.position.mouseY },
    current: { x: props.position.mouseX, y: props.position.mouseY }
  });

  const [hoveredNoteColor, setHoveredNoteColor] = useState<NoteColorKey | null>(null);
  const [menuPosition, setMenuPosition] = useState(props.position);
  const [openSubmenus, setOpenSubmenus] = useState<SubmenuId[]>([]);
  const [isSubmenuAimActive, setIsSubmenuAimActive] = useState(false);

  const noteColorKeys = Object.values(NoteColorKey);
  const isFormattingEnabled = props.formatState?.canFormat === true && props.onFormatAction !== undefined;
  const activeFontSize = props.formatState?.activeFontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE;
  const activeFont = props.formatState?.activeFont ?? NoteFontPreference.SYSTEM;
  const noteContextColorLabel = hoveredNoteColor === null
    ? withEllipsis(t("noteColor"))
    : t(`noteColors.${hoveredNoteColor}`);
  const menuStyle = {
    backgroundColor: appColors.DIALOG_BACKGROUND,
    color: appColors.DIALOG_TEXT,
    top: menuPosition.mouseY,
    left: menuPosition.mouseX,
    "--note-context-menu-item-hover-background": appColors.SETTINGS_NAV_HOVER_BACKGROUND,
    "--note-context-menu-item-hover-text": appColors.SETTINGS_NAV_HOVER_TEXT,
    "--note-context-menu-background": appColors.DIALOG_BACKGROUND,
    "--note-context-menu-text": appColors.DIALOG_TEXT,
    "--note-context-menu-label-text": appColors.DIALOG_TEXT
  } as CSSProperties;

  const openSubmenu = (submenuId: SubmenuId, event: { currentTarget: HTMLDivElement }) => {
    const closeTimer = submenuCloseTimersRef.current[submenuId];

    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      delete submenuCloseTimersRef.current[submenuId];
    }

    if (submenuId === "fontSize" || submenuId === "font") {
      const formatCloseTimer = submenuCloseTimersRef.current.format;

      if (formatCloseTimer !== undefined) {
        window.clearTimeout(formatCloseTimer);
        delete submenuCloseTimersRef.current.format;
      }
    }

    const submenuAim = updateSubmenuDirection(event);

    if (submenuAim) {
      submenuAimsRef.current[submenuId] = submenuAim;
    }

    setIsSubmenuAimActive(false);
    setOpenSubmenus((currentOpenSubmenus) => {
      const nextOpenSubmenus = currentOpenSubmenus.filter((openSubmenuId) => (
        submenuId === "fontSize" || submenuId === "font"
          ? openSubmenuId !== (submenuId === "fontSize" ? "font" : "fontSize")
          : true
      ));

      return nextOpenSubmenus.includes(submenuId)
        ? nextOpenSubmenus
        : [...nextOpenSubmenus, submenuId];
    });
  };

  const closeSubmenu = (submenuId: SubmenuId) => {
    const closeTimer = submenuCloseTimersRef.current[submenuId];

    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
    }

    submenuCloseTimersRef.current[submenuId] = window.setTimeout(() => {
      setIsSubmenuAimActive(false);
      setOpenSubmenus((currentOpenSubmenus) => currentOpenSubmenus.filter((openSubmenuId) => (
        submenuId === "format"
          ? false
          : openSubmenuId !== submenuId
      )));
      delete submenuCloseTimersRef.current[submenuId];
    }, SUBMENU_AIM_DELAY_MS);
  };

  const closeSubmenusWithAim = (...submenuIds: SubmenuId[]) => {
    const submenusToDelay = submenuIds.filter((submenuId) => {
      const submenuAim = submenuAimsRef.current[submenuId];

      return submenuAim !== undefined && isPointerMovingTowardSubmenu(pointerPathRef.current, submenuAim);
    });
    const submenusToCloseImmediately = submenuIds.filter((submenuId) => !submenusToDelay.includes(submenuId));

    if (submenusToCloseImmediately.length > 0) {
      submenusToCloseImmediately.forEach((submenuId) => {
        const closeTimer = submenuCloseTimersRef.current[submenuId];

        if (closeTimer !== undefined) {
          window.clearTimeout(closeTimer);
          delete submenuCloseTimersRef.current[submenuId];
        }
      });

      setOpenSubmenus((currentOpenSubmenus) => currentOpenSubmenus.filter((openSubmenuId) => (
        !submenusToCloseImmediately.includes(openSubmenuId)
      )));
    }

    if (submenusToDelay.length === 0) {
      setIsSubmenuAimActive(false);
      return;
    }

    setIsSubmenuAimActive(true);
    submenusToDelay.forEach(closeSubmenu);
  };

  const closeAllSubmenusWithAim = () => {
    closeSubmenusWithAim("format", "fontSize", "font");
  };

  const closeAllSubmenusImmediately = () => {
    const submenuCloseTimers = submenuCloseTimersRef.current;

    Object.values(submenuCloseTimers).forEach((closeTimer) => {
      if (closeTimer !== undefined) {
        window.clearTimeout(closeTimer);
      }
    });
    (Object.keys(submenuCloseTimers) as SubmenuId[]).forEach((submenuId) => {
      delete submenuCloseTimers[submenuId];
    });
    submenuAimsRef.current = {};
    setIsSubmenuAimActive(false);
    setOpenSubmenus([]);
  };

  const closeChildSubmenusWithAim = () => {
    closeSubmenusWithAim("fontSize", "font");
  };

  const openChildSubmenu = (submenuId: "fontSize" | "font", event: { currentTarget: HTMLDivElement }) => {
    const otherSubmenuId = submenuId === "fontSize" ? "font" : "fontSize";
    const otherSubmenuAim = submenuAimsRef.current[otherSubmenuId];

    if (
      openSubmenus.includes(otherSubmenuId)
      && otherSubmenuAim !== undefined
      && isPointerMovingTowardSubmenu(pointerPathRef.current, otherSubmenuAim)
    ) {
      setIsSubmenuAimActive(true);
      closeSubmenu(otherSubmenuId);
      return;
    }

    openSubmenu(submenuId, event);
  };

  useLayoutEffect(() => {
    const menu = menuRef.current;

    if (!menu) {
      return;
    }

    const updateMenuPosition = () => {
      const menuRect = menu.getBoundingClientRect();
      const shouldOpenLeft = props.position.mouseX + menuRect.width + MENU_VIEWPORT_MARGIN > window.innerWidth;
      const shouldOpenUp = props.position.mouseY + menuRect.height + MENU_VIEWPORT_MARGIN > window.innerHeight;
      const left = shouldOpenLeft
        ? Math.max(MENU_VIEWPORT_MARGIN, props.position.mouseX - menuRect.width)
        : Math.min(props.position.mouseX, window.innerWidth - menuRect.width - MENU_VIEWPORT_MARGIN);
      const top = shouldOpenUp
        ? Math.max(MENU_VIEWPORT_MARGIN, props.position.mouseY - menuRect.height)
        : Math.min(props.position.mouseY, window.innerHeight - menuRect.height - MENU_VIEWPORT_MARGIN);

      setMenuPosition((currentPosition) => (
        currentPosition.mouseX === left && currentPosition.mouseY === top
          ? currentPosition
          : { mouseX: left, mouseY: top }
      ));
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);

    return () => {
      window.removeEventListener("resize", updateMenuPosition);
    };
  }, [props.position]);

  useLayoutEffect(() => {
    menuRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    const submenuCloseTimers = submenuCloseTimersRef.current;

    return () => {
      Object.values(submenuCloseTimers).forEach((closeTimer) => {
        if (closeTimer !== undefined) {
          window.clearTimeout(closeTimer);
        }
      });
    };
  }, []);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const menuItem = event.target instanceof Element
      ? event.target.closest<HTMLElement>("[role='menuitem']")
      : null;

    const menu = menuItem?.closest<HTMLElement>("[role='menu']")
      ?? (event.currentTarget.matches("[role='menu']") ? event.currentTarget : null);
    const menuItems = menu
      ? Array.from(menu.querySelectorAll<HTMLElement>(":scope > [role='menuitem']:not([aria-disabled='true'])"))
      : [];

    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && menuItems.length > 0) {
      event.preventDefault();

      const currentIndex = menuItem ? menuItems.indexOf(menuItem) : -1;
      const nextIndex = event.key === "ArrowDown"
        ? (currentIndex + 1) % menuItems.length
        : (currentIndex - 1 + menuItems.length) % menuItems.length;

      menuItems[nextIndex].focus();
      return;
    }

    if (!menuItem || menuItem.getAttribute("aria-disabled") === "true") {
      return;
    }

    if (event.key === "ArrowRight" && menuItem.dataset.submenuTrigger === "true") {
      event.preventDefault();
      menuItem.click();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      menuItem.click();
    }
  };

  const handleColorKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, colorKey: NoteColorKey) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    event.preventDefault();

    const currentIndex = noteColorKeys.indexOf(colorKey);
    const nextIndex = event.key === "ArrowRight"
      ? (currentIndex + 1) % noteColorKeys.length
      : (currentIndex - 1 + noteColorKeys.length) % noteColorKeys.length;
    const nextColorKey = noteColorKeys[nextIndex];
    const nextColorButton = menuRef.current?.querySelector<HTMLButtonElement>(`[data-note-color='${nextColorKey}']`);

    nextColorButton?.focus();
    props.onNoteColorChange(nextColorKey);
  };

  return (
    <div
      aria-label={t("note")}
      aria-orientation="vertical"
      className={styles.noteContextMenu}
      data-note-context-menu="true"
      data-submenu-aim-active={isSubmenuAimActive}
      ref={menuRef}
      role="menu"
      style={menuStyle}
      tabIndex={-1}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={handleMenuKeyDown}
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={(event) => {
        pointerPathRef.current = {
          previous: pointerPathRef.current.current,
          current: {
            x: event.clientX,
            y: event.clientY
          }
        };
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onScroll={(event) => {
        if (event.currentTarget === event.target) {
          closeAllSubmenusImmediately();
        }
      }}
    >
      {props.onTogglePin && (
        <div
          className={styles.noteContextMenuItem}
          role="menuitem"
          tabIndex={0}
          onClick={props.onTogglePin}
          onPointerEnter={closeAllSubmenusWithAim}
        >
          {props.isPinned
            ? t("unpinNote")
            : t("pinNote")}
        </div>
      )}
      {props.onSelectNote && (
        <div
          className={styles.noteContextMenuItem}
          role="menuitem"
          tabIndex={0}
          onClick={props.onSelectNote}
          onPointerEnter={closeAllSubmenusWithAim}
        >
          {props.isSelectionMode && props.isSelected
            ? t("deselectNote")
            : t("selectNote")}
        </div>
      )}
      {(props.onTogglePin || props.onSelectNote) && !props.onOpenNoteWindow && (
        <Divider className={styles.noteContextMenuDivider} />
      )}
      {props.onOpenNoteWindow && (
        <>
          {(props.onTogglePin || props.onSelectNote) && (
            <Divider className={styles.noteContextMenuDivider} />
          )}
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onOpenNoteWindow}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {t("openInNewWindow")}
          </div>
          {props.onToggleFold && (
            <div
              className={styles.noteContextMenuItem}
              role="menuitem"
              tabIndex={0}
              onClick={props.onToggleFold}
              onPointerEnter={closeAllSubmenusWithAim}
            >
              {props.isFolded
                ? t("unfoldNote")
                : t("foldNote")}
            </div>
          )}
          <Divider className={styles.noteContextMenuDivider} />
        </>
      )}
      {!props.onOpenNoteWindow && props.onToggleFold && (
        <>
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onToggleFold}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {props.isFolded
              ? t("unfoldNote")
              : t("foldNote")}
          </div>
          <Divider className={styles.noteContextMenuDivider} />
        </>
      )}
      {props.showMoveActions !== false && (
        <>
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onMoveNoteToTop}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {t("moveNoteToTop")}
          </div>
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onMoveNoteToBottom}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {t("moveNoteToBottom")}
          </div>
          <Divider className={styles.noteContextMenuDivider} />
        </>
      )}
      {props.showFormatActions !== false && (
        <div
          className={`${styles.noteContextMenuItem} ${!isFormattingEnabled ? styles.noteContextMenuItemDisabled : ""}`}
          aria-disabled={!isFormattingEnabled}
          aria-expanded={openSubmenus.includes("format")}
          aria-haspopup="menu"
          data-submenu-open={openSubmenus.includes("format")}
          data-submenu-trigger="true"
          role="menuitem"
          tabIndex={isFormattingEnabled ? 0 : -1}
          onClick={(event) => openSubmenu("format", event)}
          onPointerEnter={(event) => openSubmenu("format", event)}
          onPointerLeave={() => closeSubmenu("format")}
        >
          <span className={styles.noteContextMenuItemText}>
            {t("format")}
          </span>
          <span className={styles.noteContextMenuSubmenuArrow} aria-hidden="true">›</span>
          {isFormattingEnabled && (
            <div
              aria-label={t("format")}
              className={styles.noteContextMenuSubmenu}
              onPointerEnter={(event) => openSubmenu("format", event)}
              onPointerLeave={() => closeSubmenu("format")}
              role="menu"
            >
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isBoldActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.BOLD)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.bold")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isItalicActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.ITALIC)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.italic")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isUnderlineActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.UNDERLINE)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.underline")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isStrikethroughActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.STRIKETHROUGH)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.strikethrough")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isHighlightActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.HIGHLIGHT)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.highlight")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isInlineCodeActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.INLINE_CODE)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.inlineCode")}
              </div>
              <Divider className={styles.noteContextMenuDivider} />
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isSuperscriptActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.SUPERSCRIPT)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.superscript")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isSubscriptActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.SUBSCRIPT)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.subscript")}
              </div>
              <Divider className={styles.noteContextMenuDivider} />
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isBulletListActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.BULLET_LIST)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.bulletList")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isDashedListActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.DASHED_LIST)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.dashedList")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isNumberedListActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.NUMBERED_LIST)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.numberedList")}
              </div>
              <div
                className={`${styles.noteContextMenuItem} ${props.formatState?.isChecklistActive ? styles.noteContextMenuItemActive : ""}`}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.CHECKLIST)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.checklist")}
              </div>
              <Divider className={styles.noteContextMenuDivider} />
              <div
                className={styles.noteContextMenuItem}
                aria-expanded={openSubmenus.includes("fontSize")}
                aria-haspopup="menu"
                data-submenu-open={openSubmenus.includes("fontSize")}
                data-submenu-trigger="true"
                role="menuitem"
                tabIndex={0}
                onClick={(event) => openChildSubmenu("fontSize", event)}
                onPointerEnter={(event) => openChildSubmenu("fontSize", event)}
              >
                <span className={styles.noteContextMenuItemText}>
                  {t("formatting.fontSize")}
                </span>
                <span className={styles.noteContextMenuSubmenuArrow} aria-hidden="true">›</span>
                <div
                  aria-label={t("formatting.fontSize")}
                  className={`${styles.noteContextMenuSubmenu} ${styles.noteContextMenuFontSizeSubmenu}`}
                  onPointerEnter={(event) => openSubmenu("fontSize", event)}
                  role="menu"
                >
                  {NOTE_CONTENT_FONT_SIZE_OPTIONS.map((fontSize) => (
                    <div
                      className={`${styles.noteContextMenuItem} ${!props.formatState?.isFontSizeMixed && activeFontSize === fontSize ? styles.noteContextMenuItemActive : ""}`}
                      key={fontSize}
                      role="menuitem"
                      tabIndex={0}
                      onClick={() => props.onFormatAction?.({
                        command: RichTextFormatCommand.FONT_SIZE,
                        fontSize
                      })}
                    >
                      {fontSize}
                    </div>
                  ))}
                </div>
              </div>
              <div
                className={styles.noteContextMenuItem}
                aria-expanded={openSubmenus.includes("font")}
                aria-haspopup="menu"
                data-submenu-open={openSubmenus.includes("font")}
                data-submenu-trigger="true"
                role="menuitem"
                tabIndex={0}
                onClick={(event) => openChildSubmenu("font", event)}
                onPointerEnter={(event) => openChildSubmenu("font", event)}
              >
                <span className={styles.noteContextMenuItemText}>
                  {t("formatting.font")}
                </span>
                <span className={styles.noteContextMenuSubmenuArrow} aria-hidden="true">›</span>
                <div
                  aria-label={t("formatting.font")}
                  className={styles.noteContextMenuSubmenu}
                  onPointerEnter={(event) => openSubmenu("font", event)}
                  role="menu"
                >
                  {NOTE_FONT_CATEGORIES.map((fontCategory) => (
                    <div className={styles.noteContextMenuFontCategory} key={fontCategory}>
                      <div className={styles.noteContextMenuLabelItem}>
                        {t(`fontCategories.${fontCategory}`)}
                      </div>
                      {NOTE_FONT_OPTIONS
                        .filter((fontOption) => fontOption.category === fontCategory)
                        .map((fontOption) => (
                          <div
                            className={`${styles.noteContextMenuItem} ${!props.formatState?.isFontMixed && activeFont === fontOption.value ? styles.noteContextMenuItemActive : ""}`}
                            key={fontOption.value}
                            role="menuitem"
                            tabIndex={0}
                            onClick={() => props.onFormatAction?.({
                              command: RichTextFormatCommand.FONT_FAMILY,
                              noteFont: fontOption.value
                            })}
                          >
                            {t(fontOption.labelKey)}
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
              <Divider className={styles.noteContextMenuDivider} />
              <div
                className={styles.noteContextMenuItem}
                role="menuitem"
                tabIndex={0}
                onClick={() => props.onFormatAction?.(RichTextFormatCommand.CLEAR_FORMATTING)}
                onPointerEnter={closeChildSubmenusWithAim}
              >
                {t("formatting.clearFormatting")}
              </div>
            </div>
          )}
        </div>
      )}
      <div
        className={styles.noteContextMenuItem}
        role="menuitem"
        tabIndex={0}
        onClick={props.onDuplicateNote}
        onPointerEnter={closeAllSubmenusWithAim}
      >
        {t("duplicate")}
      </div>
      {props.showTitleVisibilityAction !== false && (
        <>
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onToggleTitleVisibility}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {props.isTitleHidden
              ? t("showTitle")
              : t("hideTitle")}
          </div>
          <Divider className={styles.noteContextMenuDivider} />
        </>
      )}
      {props.showTitleVisibilityAction === false && (
        <Divider className={styles.noteContextMenuDivider} />
      )}
      <div
        className={styles.noteContextColorRow}
        role="radiogroup"
        aria-label={t("noteColor")}
      >
        <div className={styles.noteContextColorStrip} onMouseLeave={() => setHoveredNoteColor(null)}>
          {noteColorKeys.map((colorKey) => {
            const isSelected = props.selectedColor === colorKey;
            const isHovered = hoveredNoteColor === colorKey;

            return (
              <button
                aria-checked={isSelected}
                aria-label={t(`noteColors.${colorKey}`)}
                className={styles.noteContextColorButton}
                data-note-color={colorKey}
                key={colorKey}
                role="radio"
                title={t(`noteColors.${colorKey}`)}
                type="button"
                onClick={() => props.onNoteColorChange(colorKey)}
                onKeyDown={(event) => handleColorKeyDown(event, colorKey)}
                onMouseEnter={() => setHoveredNoteColor(colorKey)}
              >
                <span
                  aria-hidden="true"
                  className={styles.noteContextColorSwatch}
                  style={{
                    backgroundColor: NoteColors.light[colorKey],
                    borderColor: isHovered ? appColors.MAIN : "rgba(0, 0, 0, 0.3)",
                    boxShadow: isHovered ? "inset 0 0 0 1px rgba(255, 255, 255, 0.65)" : undefined,
                    transform: isHovered ? "scale(1.24)" : undefined
                  }}
                >
                  {isSelected && (
                    <span
                      className={styles.noteContextColorSelectionDot}
                      style={{ backgroundColor: "#FFFFFF" }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className={styles.noteContextMenuLabelItem}>
        {noteContextColorLabel}
      </div>
      <Divider className={styles.noteContextMenuDivider} />
      <div
        className={styles.noteContextMenuItem}
        role="menuitem"
        tabIndex={0}
        onClick={props.onDeleteNote}
        onPointerEnter={closeAllSubmenusWithAim}
      >
        {t("deleteNote")}
      </div>
      {props.onCloseWindow && (
        <>
          <Divider className={styles.noteContextMenuDivider} />
          <div
            className={styles.noteContextMenuItem}
            role="menuitem"
            tabIndex={0}
            onClick={props.onCloseWindow}
            onPointerEnter={closeAllSubmenusWithAim}
          >
            {t("closeWindow")}
          </div>
        </>
      )}
    </div>
  );
}

export default NoteContextMenu;
