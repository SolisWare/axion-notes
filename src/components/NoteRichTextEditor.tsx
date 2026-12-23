/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { BulletList } from "@tiptap/extension-bullet-list";
import FontFamily from "@tiptap/extension-font-family";
import { Mark as ProseMirrorMark, Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
import { AllSelection, EditorState, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { Editor, Extension, JSONContent, Mark, mergeAttributes } from "@tiptap/core";
import { CSSProperties, MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TiptapDocument } from "../types/NoteType";
import { RichTextFormatAction, RichTextFormatCommand } from "../types/RichTextFormatCommand";
import { getInactiveRichTextFormatState, RichTextFormatState } from "../types/RichTextFormatState";
import { getNoteFontFamily, getNoteFontPreferenceByFontFamily, NoteFontPreference } from "../settings/NoteFontPreference";
import { DEFAULT_NOTE_CONTENT_FONT_SIZE, NOTE_CONTENT_FONT_SIZE_OPTIONS, NoteFontSize } from "../settings/NoteFontSize";
import { getAppColors } from "../theme/AppColors";
import { SystemTheme } from "../theme/SystemTheme";
import styles from "./NoteRichTextEditor.module.css";

const NOTE_TEXTAREA_DEFAULT_FONT_FAMILY = "monospace";
const BULLET_LIST_MARKER_TYPE_ATTRIBUTE = "listMarkerType";
const BULLET_LIST_MARKER_TYPE_BULLET = "bullet";
const BULLET_LIST_MARKER_TYPE_DASH = "dash";
const DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE = "dashListFontSize";
const DASH_LIST_MARKER_FONT_SIZE_PROPERTY = "--note-dash-list-marker-font-size";
const FONT_SIZE_FEEDBACK_TIMEOUT_MS = 900;
let focusedEditorId: string | null = null;

const MarkerBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      [BULLET_LIST_MARKER_TYPE_ATTRIBUTE]: {
        default: BULLET_LIST_MARKER_TYPE_BULLET,
        parseHTML: (element: HTMLElement) => (
          element.getAttribute("data-list-marker-type") === BULLET_LIST_MARKER_TYPE_DASH
            ? BULLET_LIST_MARKER_TYPE_DASH
            : BULLET_LIST_MARKER_TYPE_BULLET
        ),
        renderHTML: (attributes: Record<string, string>) => (
          attributes[BULLET_LIST_MARKER_TYPE_ATTRIBUTE] === BULLET_LIST_MARKER_TYPE_DASH
            ? { "data-list-marker-type": BULLET_LIST_MARKER_TYPE_DASH }
            : {}
        )
      }
    };
  }
});

const dashListMarkerSizePluginKey = new PluginKey<DecorationSet>("dashListMarkerSize");

function getFontSizeFromMarks(marks: readonly ProseMirrorMark[]): string | undefined {
  const textStyleMark = marks.find((mark) => mark.type.name === "textStyle");
  const markedFontSize = textStyleMark?.attrs.fontSize;
  const noteFontSize = getNoteFontSizePreference(
    typeof markedFontSize === "string" ? markedFontSize : undefined
  );

  return noteFontSize === undefined ? undefined : `${noteFontSize}px`;
}

function getFirstTextFontSize(node: ProseMirrorNode | null): string | undefined {
  let fontSize: string | undefined;

  node?.descendants((descendant) => {
    if (fontSize || !descendant.isText) {
      return !fontSize;
    }

    fontSize = getFontSizeFromMarks(descendant.marks);

    return false;
  });

  return fontSize;
}

function getDashListItemMarkerFontSize(node: ProseMirrorNode): string | undefined {
  const paragraph = node.firstChild;

  if (paragraph?.content.size) {
    return getFirstTextFontSize(paragraph);
  }

  return normalizeDashListFontSize(node.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]);
}

function getParentBulletListMarkerType(state: EditorState, position: number): string | undefined {
  const $position = state.doc.resolve(position);

  for (let depth = $position.depth; depth >= 0; depth -= 1) {
    const node = $position.node(depth);

    if (node.type.name === "bulletList") {
      return node.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE] === BULLET_LIST_MARKER_TYPE_DASH
        ? BULLET_LIST_MARKER_TYPE_DASH
        : BULLET_LIST_MARKER_TYPE_BULLET;
    }
  }

  return undefined;
}

type ActiveDashListItemFontSize = {
  fontSize: string;
  listItemNode: ProseMirrorNode;
  listItemPosition: number;
  emptyParagraphRange?: {
    from: number;
    to: number;
  };
};

function normalizeDashListFontSize(fontSize: unknown): string | undefined {
  const noteFontSize = getNoteFontSizePreference(typeof fontSize === "string" ? fontSize : undefined);

  return noteFontSize === undefined ? undefined : `${noteFontSize}px`;
}

function getActiveDashListItemFontSize(state: EditorState): ActiveDashListItemFontSize | undefined {
  if (!state.selection.empty) {
    return undefined;
  }

  const { $from } = state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    const parent = $from.node(depth - 1);

    const isDashedListItem = node.type.name === "listItem"
      && parent.type.name === "bulletList"
      && (
        parent.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE] === BULLET_LIST_MARKER_TYPE_DASH
        || getParentBulletListMarkerType(state, $from.before(depth - 1)) === BULLET_LIST_MARKER_TYPE_DASH
      );

    if (isDashedListItem) {
      const listItemIndex = $from.index(depth - 1);
      const previousListItem = listItemIndex > 0 ? parent.child(listItemIndex - 1) : null;
      const containingListItem = depth >= 2 && $from.node(depth - 2).type.name === "listItem"
        ? $from.node(depth - 2)
        : null;
      const fontSize = getFontSizeFromMarks(state.storedMarks ?? $from.marks())
        ?? normalizeDashListFontSize(node.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE])
        ?? getFirstTextFontSize(previousListItem?.firstChild ?? null)
        ?? normalizeDashListFontSize(previousListItem?.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE])
        ?? getFirstTextFontSize(containingListItem?.firstChild ?? null)
        ?? normalizeDashListFontSize(containingListItem?.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]);

      if (!fontSize) {
        return undefined;
      }

      return {
        fontSize,
        listItemNode: node,
        listItemPosition: $from.before(depth),
        emptyParagraphRange: $from.parent.content.size === 0
          ? {
            from: $from.before($from.depth),
            to: $from.after($from.depth)
          }
          : undefined
      };
    }
  }

  return undefined;
}

function getDashListMarkerSizeDecorations(state: EditorState): DecorationSet {
  const decorations: Decoration[] = [];
  const activeListItem = getActiveDashListItemFontSize(state);

  state.doc.descendants((node, position, parent) => {
    if (
      node.type.name !== "listItem"
      || parent?.type.name !== "bulletList"
      || parent.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE] !== BULLET_LIST_MARKER_TYPE_DASH
    ) {
      return true;
    }

    const fontSize = activeListItem?.listItemPosition === position && activeListItem.emptyParagraphRange
      ? activeListItem.fontSize
      : getDashListItemMarkerFontSize(node);

    decorations.push(Decoration.node(position, position + node.nodeSize, {
      // Define the variable on every item so a nested item without an
      // explicit text size cannot inherit a stale value from its parent.
      style: `${DASH_LIST_MARKER_FONT_SIZE_PROPERTY}: ${fontSize ?? "1em"}`
    }));

    return true;
  });

  if (activeListItem?.emptyParagraphRange) {
    decorations.push(Decoration.node(
      activeListItem.emptyParagraphRange.from,
      activeListItem.emptyParagraphRange.to,
      {
        "data-empty-dash-list-caret": "true",
        style: `font-size: ${activeListItem.fontSize}`
      }
    ));
  }

  return DecorationSet.create(state.doc, decorations);
}

const DashListMarkerSize = Extension.create({
  name: "dashListMarkerSize",

  addGlobalAttributes() {
    return [{
      types: ["listItem"],
      attributes: {
        [DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]: {
          default: null,
          keepOnSplit: true,
          parseHTML: (element: HTMLElement) => normalizeDashListFontSize(
            element.getAttribute("data-dash-list-font-size")
          ) ?? null,
          renderHTML: (attributes: Record<string, unknown>) => {
            const fontSize = normalizeDashListFontSize(attributes[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]);

            return fontSize ? { "data-dash-list-font-size": fontSize } : {};
          }
        }
      }
    }];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: dashListMarkerSizePluginKey,
        state: {
          init: (_configuration, state) => getDashListMarkerSizeDecorations(state),
          apply: (_transaction, _decorations, _oldState, newState) => getDashListMarkerSizeDecorations(newState)
        },
        props: {
          decorations: (state) => dashListMarkerSizePluginKey.getState(state) ?? null
        },
        appendTransaction: (_transactions, _oldState, newState) => {
          const activeListItem = getActiveDashListItemFontSize(newState);
          const transaction = newState.tr;
          let hasChanged = false;
          const currentMarks = newState.storedMarks ?? newState.selection.$from.marks();

          newState.doc.descendants((node, position) => {
            if (
              node.type.name === "listItem"
              && node.firstChild?.content.size
              && node.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE] !== null
            ) {
              // This attribute only carries formatting while an item is
              // empty. Once text exists, its marks are the source of truth.
              transaction.setNodeAttribute(
                position,
                DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE,
                null
              );
              hasChanged = true;
            }

            if (node.type.name !== "bulletList") {
              return true;
            }

            const parentMarkerType = getParentBulletListMarkerType(newState, position);

            if (
              parentMarkerType
              && node.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE] !== parentMarkerType
            ) {
              transaction.setNodeAttribute(
                position,
                BULLET_LIST_MARKER_TYPE_ATTRIBUTE,
                parentMarkerType
              );
              hasChanged = true;
            }

            return true;
          });

          if (activeListItem?.emptyParagraphRange) {
            const persistedFontSize = normalizeDashListFontSize(
              activeListItem.listItemNode.attrs[DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]
            );

            if (persistedFontSize !== activeListItem.fontSize) {
              transaction.setNodeAttribute(
                activeListItem.listItemPosition,
                DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE,
                activeListItem.fontSize
              );
              hasChanged = true;
            }

            const textStyleType = newState.schema.marks.textStyle;

            if (textStyleType && getFontSizeFromMarks(currentMarks) !== activeListItem.fontSize) {
              const currentTextStyleMark = currentMarks.find((mark) => mark.type === textStyleType);

              transaction.addStoredMark(textStyleType.create({
                ...(currentTextStyleMark?.attrs ?? {}),
                fontSize: activeListItem.fontSize
              }));
              hasChanged = true;
            }
          }

          if (hasChanged && transaction.storedMarks === null) {
            // Document-changing steps clear stored marks. Preserve them after
            // persisting list attributes so newly typed text keeps its format.
            transaction.setStoredMarks(currentMarks);
          }

          return hasChanged ? transaction : null;
        }
      })
    ];
  }
});

const InlineCode = Mark.create({
  name: "inlineCode",

  code: true,

  excludes: "_",

  parseHTML() {
    return [
      {
        tag: "code"
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["code", mergeAttributes(HTMLAttributes), 0];
  }
});

const Highlight = Mark.create({
  name: "highlight",

  parseHTML() {
    return [
      {
        tag: "mark"
      },
      {
        style: "background-color",
        getAttrs: (value) => (
          typeof value === "string" && value.length > 0
            ? {}
            : false
        )
      }
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "mark",
      mergeAttributes(HTMLAttributes),
      0
    ];
  }
});

type NoteRichTextEditorChange = {
  content: string;
  richContent?: TiptapDocument;
};

type NoteRichTextEditorProps = {
  theme?: SystemTheme;
  fontFamily?: string;
  fontSize?: NoteFontSize;
  contentTopInset?: number;
  placeholder: string;
  content: string;
  richContent?: TiptapDocument;
  formatActionRequest?: RichTextFormatActionRequest | null;
  onChange?: (change: NoteRichTextEditorChange) => void;
  onFormatStateChange?: (state: RichTextFormatState) => void;
  onFormatActionRequestHandled?: (requestId: number) => void;
};

export type RichTextFormatActionRequest = {
  id: number;
  command: RichTextFormatAction;
};

function getPlainTextDocument(content: string): TiptapDocument {
  return {
    type: "doc",
    content: content.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      content: line.length > 0
        ? [{
          type: "text",
          text: line
        }]
        : undefined
    }))
  };
}

function hasRichFormatting(content: JSONContent): boolean {
  if (content.marks && content.marks.length > 0) {
    return true;
  }

  if (content.type && !["doc", "paragraph", "text"].includes(content.type)) {
    return true;
  }

  return content.content?.some(hasRichFormatting) ?? false;
}

function getNoteFontSizePreference(fontSize: string | undefined): NoteFontSize | undefined {
  if (!fontSize) {
    return undefined;
  }

  const parsedFontSize = Number.parseFloat(fontSize);

  return NOTE_CONTENT_FONT_SIZE_OPTIONS.find((fontSizeOption) => fontSizeOption === parsedFontSize);
}

function getClosestFontSizeOption(fontSize: number): NoteFontSize {
  return NOTE_CONTENT_FONT_SIZE_OPTIONS.reduce((closestFontSize, fontSizeOption) => (
    Math.abs(fontSizeOption - fontSize) < Math.abs(closestFontSize - fontSize)
      ? fontSizeOption
      : closestFontSize
  ), NOTE_CONTENT_FONT_SIZE_OPTIONS[0]);
}

function getSteppedFontSize(fontSize: number, direction: 1 | -1): NoteFontSize {
  const closestFontSize = getClosestFontSizeOption(fontSize);
  const closestFontSizeIndex = NOTE_CONTENT_FONT_SIZE_OPTIONS.indexOf(closestFontSize);
  const nextFontSizeIndex = Math.max(
    0,
    Math.min(NOTE_CONTENT_FONT_SIZE_OPTIONS.length - 1, closestFontSizeIndex + direction)
  );

  return NOTE_CONTENT_FONT_SIZE_OPTIONS[nextFontSizeIndex];
}

function getFontSizeFromTextStyleMark(textStyleMark: ProseMirrorMark | undefined, fallbackFontSize: NoteFontSize): NoteFontSize {
  const fontSize = getNoteFontSizePreference(textStyleMark?.attrs.fontSize);

  return fontSize ?? fallbackFontSize;
}

function getFontSizeFeedbackLabel(fontSizes: NoteFontSize[]): string {
  const uniqueFontSizes = [...new Set(fontSizes)].sort((firstFontSize, secondFontSize) => firstFontSize - secondFontSize);

  if (uniqueFontSizes.length === 0) {
    return "";
  }

  if (uniqueFontSizes.length === 1) {
    return `${uniqueFontSizes[0]} px`;
  }

  return `${uniqueFontSizes[0]}-${uniqueFontSizes[uniqueFontSizes.length - 1]} px`;
}

function getSelectionFontState(editor: Editor): Pick<RichTextFormatState, "activeFontSize" | "isFontSizeMixed" | "activeFont" | "isFontMixed"> {
  const { state } = editor;

  if (state.selection.empty) {
    const textStyleAttributes = editor.getAttributes("textStyle");

    return {
      activeFontSize: getNoteFontSizePreference(textStyleAttributes.fontSize),
      isFontSizeMixed: false,
      activeFont: getNoteFontPreferenceByFontFamily(textStyleAttributes.fontFamily),
      isFontMixed: false
    };
  }

  const fontSizes = new Set<NoteFontSize>();
  const fonts = new Set<NoteFontPreference>();

  state.doc.nodesBetween(state.selection.from, state.selection.to, (node) => {
    if (!node.isText) {
      return;
    }

    const textStyleMark = node.marks.find((mark) => mark.type.name === "textStyle");

    fontSizes.add(getNoteFontSizePreference(textStyleMark?.attrs.fontSize) ?? DEFAULT_NOTE_CONTENT_FONT_SIZE);
    fonts.add(getNoteFontPreferenceByFontFamily(textStyleMark?.attrs.fontFamily) ?? NoteFontPreference.SYSTEM);
  });

  return {
    activeFontSize: fontSizes.size === 1 ? [...fontSizes][0] : undefined,
    isFontSizeMixed: fontSizes.size > 1,
    activeFont: fonts.size === 1 ? [...fonts][0] : undefined,
    isFontMixed: fonts.size > 1
  };
}

function getFormatState(editor: Editor) {
  const activeBulletListMarkerType = getActiveBulletListMarkerType(editor);
  const selectionFontState = getSelectionFontState(editor);

  return {
    canFormat: true,
    isBoldActive: editor.isActive("bold"),
    isItalicActive: editor.isActive("italic"),
    isUnderlineActive: editor.isActive("underline"),
    isStrikethroughActive: editor.isActive("strike"),
    isInlineCodeActive: editor.isActive("inlineCode"),
    isHighlightActive: editor.isActive("highlight"),
    isSuperscriptActive: editor.isActive("superscript"),
    isSubscriptActive: editor.isActive("subscript"),
    isBulletListActive: activeBulletListMarkerType === BULLET_LIST_MARKER_TYPE_BULLET,
    isDashedListActive: activeBulletListMarkerType === BULLET_LIST_MARKER_TYPE_DASH,
    isNumberedListActive: editor.isActive("orderedList"),
    isChecklistActive: editor.isActive("taskList"),
    ...selectionFontState
  };
}

function getActiveBulletListMarkerType(editor: Editor): string | undefined {
  const { selection } = editor.state;
  const { $from, $to, empty } = selection;
  const fromMarkerType = getBulletListMarkerTypeAtPosition($from);

  if (empty) {
    return fromMarkerType;
  }

  const toMarkerType = getBulletListMarkerTypeAtPosition($to);

  if (fromMarkerType && toMarkerType) {
    return fromMarkerType === toMarkerType ? fromMarkerType : undefined;
  }

  if (!(selection instanceof AllSelection)) {
    return undefined;
  }

  const markerTypes = new Set<string>();

  editor.state.doc.nodesBetween(editor.state.selection.from, editor.state.selection.to, (node) => {
    if (node.type.name !== "bulletList") {
      return;
    }

    const markerType = node.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE];

    if (typeof markerType === "string") {
      markerTypes.add(markerType);
    }
  });

  return markerTypes.size === 1 ? [...markerTypes][0] : undefined;
}

function getBulletListMarkerTypeAtPosition(position: ResolvedPos): string | undefined {
  for (let depth = position.depth; depth > 0; depth -= 1) {
    const node = position.node(depth);

    if (node.type.name === "bulletList") {
      const markerType = node.attrs[BULLET_LIST_MARKER_TYPE_ATTRIBUTE];
      return typeof markerType === "string" ? markerType : undefined;
    }
  }

  return undefined;
}

function clearFocusedFormatState(editorId: string) {
  if (focusedEditorId !== editorId) {
    return;
  }

  focusedEditorId = null;
  window.api.menu.setRichTextFormatState(getInactiveRichTextFormatState());
}

function getRichTextFormatCommand(action: RichTextFormatAction): RichTextFormatCommand {
  return typeof action === "string" ? action : action.command;
}

function applyFontSizeStep(editor: Editor, direction: 1 | -1, fallbackFontSize: NoteFontSize): string | undefined {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;
  const textStyleType = state.schema.marks.textStyle;

  if (!textStyleType) {
    return undefined;
  }

  if (empty) {
    const activeFontSize = getNoteFontSizePreference(editor.getAttributes("textStyle").fontSize) ?? fallbackFontSize;
    const nextFontSize = getSteppedFontSize(activeFontSize, direction);

    editor.chain().focus().setFontSize(`${nextFontSize}px`).run();

    return `${nextFontSize} px`;
  }

  const nextFontSizes: NoteFontSize[] = [];
  const transaction = state.tr;

  state.doc.nodesBetween(from, to, (node, position) => {
    if (!node.isText) {
      return;
    }

    const textStyleMark = node.marks.find((mark) => mark.type === textStyleType);
    const currentFontSize = getFontSizeFromTextStyleMark(textStyleMark, fallbackFontSize);
    const nextFontSize = getSteppedFontSize(currentFontSize, direction);
    const nextTextStyleAttributes = {
      ...(textStyleMark?.attrs ?? {}),
      fontSize: `${nextFontSize}px`
    };
    const markStart = Math.max(position, from);
    const markEnd = Math.min(position + node.nodeSize, to);

    if (markStart >= markEnd) {
      return;
    }

    transaction.removeMark(markStart, markEnd, textStyleType);
    transaction.addMark(markStart, markEnd, textStyleType.create(nextTextStyleAttributes));
    nextFontSizes.push(nextFontSize);
  });

  if (nextFontSizes.length === 0) {
    return undefined;
  }

  view.dispatch(transaction.scrollIntoView());
  editor.commands.focus();

  return getFontSizeFeedbackLabel(nextFontSizes);
}

function applyRichTextFormatCommand(editor: Editor, action: RichTextFormatAction, fallbackFontSize: NoteFontSize = DEFAULT_NOTE_CONTENT_FONT_SIZE): string | undefined {
  const command = getRichTextFormatCommand(action);
  const commandChain = editor.chain().focus();

  switch (command) {
    case RichTextFormatCommand.BOLD:
      commandChain.toggleBold().run();
      break;
    case RichTextFormatCommand.ITALIC:
      commandChain.toggleItalic().run();
      break;
    case RichTextFormatCommand.UNDERLINE:
      commandChain.toggleUnderline().run();
      break;
    case RichTextFormatCommand.STRIKETHROUGH:
      commandChain.toggleStrike().run();
      break;
    case RichTextFormatCommand.HIGHLIGHT:
      commandChain.toggleMark("highlight").run();
      break;
    case RichTextFormatCommand.INLINE_CODE:
      commandChain.toggleMark("inlineCode").run();
      break;
    case RichTextFormatCommand.SUPERSCRIPT:
      editor.chain().focus().unsetSubscript().toggleSuperscript().run();
      break;
    case RichTextFormatCommand.SUBSCRIPT:
      editor.chain().focus().unsetSuperscript().toggleSubscript().run();
      break;
    case RichTextFormatCommand.BULLET_LIST:
      toggleBulletList(editor, BULLET_LIST_MARKER_TYPE_BULLET);
      break;
    case RichTextFormatCommand.DASHED_LIST:
      toggleBulletList(editor, BULLET_LIST_MARKER_TYPE_DASH);
      break;
    case RichTextFormatCommand.NUMBERED_LIST:
      commandChain.toggleOrderedList().run();
      break;
    case RichTextFormatCommand.CHECKLIST:
      commandChain.toggleTaskList().run();
      break;
    case RichTextFormatCommand.FONT_SIZE:
      if (typeof action === "string" || action.command !== RichTextFormatCommand.FONT_SIZE || action.fontSize === DEFAULT_NOTE_CONTENT_FONT_SIZE) {
        commandChain.unsetFontSize();

        if (
          editor.state.selection.empty
          && editor.state.selection.$from.parent.content.size === 0
          && editor.isActive("bulletList", {
            [BULLET_LIST_MARKER_TYPE_ATTRIBUTE]: BULLET_LIST_MARKER_TYPE_DASH
          })
        ) {
          commandChain.updateAttributes("listItem", {
            [DASH_LIST_ITEM_FONT_SIZE_ATTRIBUTE]: null
          });
        }

        commandChain.run();
        break;
      }

      commandChain.setFontSize(`${action.fontSize}px`).run();
      break;
    case RichTextFormatCommand.INCREASE_FONT_SIZE:
      return applyFontSizeStep(editor, 1, fallbackFontSize);
    case RichTextFormatCommand.DECREASE_FONT_SIZE:
      return applyFontSizeStep(editor, -1, fallbackFontSize);
    case RichTextFormatCommand.FONT_FAMILY:
      if (typeof action === "string" || action.command !== RichTextFormatCommand.FONT_FAMILY || action.noteFont === NoteFontPreference.SYSTEM) {
        commandChain.unsetFontFamily().run();
        break;
      }

      commandChain.setFontFamily(getNoteFontFamily(action.noteFont) ?? "").run();
      break;
    case RichTextFormatCommand.CLEAR_FORMATTING:
      commandChain
        .unsetBold()
        .unsetItalic()
        .unsetUnderline()
        .unsetStrike()
        .unsetMark("highlight")
        .unsetMark("inlineCode")
        .unsetSuperscript()
        .unsetSubscript()
        .run();
      break;
  }
}

function toggleBulletList(editor: Editor, listMarkerType: string) {
  const listMarkerTypeAttributes = {
    [BULLET_LIST_MARKER_TYPE_ATTRIBUTE]: listMarkerType
  };

  if (!editor.isActive("bulletList")) {
    editor
      .chain()
      .focus()
      .toggleBulletList()
      .updateAttributes("bulletList", listMarkerTypeAttributes)
      .run();
    return;
  }

  if (editor.isActive("bulletList", listMarkerTypeAttributes)) {
    editor.chain().focus().toggleBulletList().run();
    return;
  }

  editor.chain().focus().updateAttributes("bulletList", listMarkerTypeAttributes).run();
}

function publishFormatState(editor: Editor, onFormatStateChange?: (state: RichTextFormatState) => void) {
  const formatState = getFormatState(editor);
  window.api.menu.setRichTextFormatState(formatState);
  onFormatStateChange?.(formatState);
}

function NoteRichTextEditor(props: NoteRichTextEditorProps) {
  const editorId = useMemo(() => crypto.randomUUID(), []);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const fontSizeFeedbackTimer = useRef<number | undefined>(undefined);
  const fallbackFontSizeRef = useRef<NoteFontSize>(props.fontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE);
  const [fontSizeFeedbackLabel, setFontSizeFeedbackLabel] = useState<string | null>(null);
  const {
    formatActionRequest,
    onChange,
    onFormatActionRequestHandled,
    onFormatStateChange
  } = props;
  const appColors = getAppColors(props.theme ?? SystemTheme.LIGHT);
  const editorStyle = {
    "--note-rich-text-color": appColors.NOTE_TEXT,
    "--note-rich-text-font-family": props.fontFamily ?? NOTE_TEXTAREA_DEFAULT_FONT_FAMILY,
    "--note-rich-text-font-size": `${props.fontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE}px`,
    "--note-rich-text-content-top-inset": `${props.contentTopInset ?? 0}px`,
    "--note-rich-text-highlight-background": appColors.NOTE_HIGHLIGHT_BACKGROUND,
    "--note-rich-text-highlight-color": appColors.NOTE_HIGHLIGHT_TEXT,
    "--note-rich-text-inline-code-background": appColors.NOTE_INLINE_CODE_BACKGROUND,
    "--note-rich-text-inline-code-color": appColors.NOTE_INLINE_CODE_TEXT,
    "--note-rich-text-placeholder-color": appColors.NOTE_PLACEHOLDER_TEXT
  } as CSSProperties;
  
  const editorContent = useMemo(() => props.richContent ?? getPlainTextDocument(props.content), [props.content, props.richContent]);

  useEffect(() => {
    fallbackFontSizeRef.current = props.fontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE;
  }, [props.fontSize]);

  const showFontSizeFeedback = useCallback((feedbackLabel: string | undefined) => {
    if (!feedbackLabel) {
      return;
    }

    setFontSizeFeedbackLabel(feedbackLabel);

    if (fontSizeFeedbackTimer.current !== undefined) {
      window.clearTimeout(fontSizeFeedbackTimer.current);
    }

    fontSizeFeedbackTimer.current = window.setTimeout(() => {
      setFontSizeFeedbackLabel(null);
      fontSizeFeedbackTimer.current = undefined;
    }, FONT_SIZE_FEEDBACK_TIMEOUT_MS);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        bulletList: false,
        code: false,
        codeBlock: false,
        heading: false,
        horizontalRule: false,
        underline: false
      }),
      MarkerBulletList,
      DashListMarkerSize,
      TaskList,
      TaskItem.configure({
        nested: true
      }),
      TextStyle,
      FontSize,
      FontFamily,
      InlineCode,
      Highlight,
      Superscript,
      Subscript,
      Underline,
      Placeholder.configure({
        placeholder: props.placeholder
      })
    ],
    content: editorContent,
    editorProps: {
      attributes: {
        class: styles.editorSurface
      },
      handleKeyDown: (_view, event) => {
        const isModifierPressed = window.api.os.isMac ? event.metaKey : event.ctrlKey;

        if (!isModifierPressed || event.altKey) {
          return false;
        }

        const isIncreaseShortcut = event.key === "+" || event.key === "=";
        const isDecreaseShortcut = event.key === "-";
        const isHighlightShortcut = event.shiftKey && event.key.toLowerCase() === "h";
        const isInlineCodeShortcut = !event.shiftKey && event.key.toLowerCase() === "m";
        const isClearFormattingShortcut = !event.shiftKey && event.key === "\\";

        if (!isIncreaseShortcut && !isDecreaseShortcut && !isHighlightShortcut && !isInlineCodeShortcut && !isClearFormattingShortcut) {
          return false;
        }

        event.preventDefault();
        focusedEditorId = editorId;

        if (isIncreaseShortcut || isDecreaseShortcut) {
          showFontSizeFeedback(applyFontSizeStep(editor, isIncreaseShortcut ? 1 : -1, fallbackFontSizeRef.current));
        } else if (isHighlightShortcut) {
          applyRichTextFormatCommand(editor, RichTextFormatCommand.HIGHLIGHT, fallbackFontSizeRef.current);
        } else if (isInlineCodeShortcut) {
          applyRichTextFormatCommand(editor, RichTextFormatCommand.INLINE_CODE, fallbackFontSizeRef.current);
        } else {
          applyRichTextFormatCommand(editor, RichTextFormatCommand.CLEAR_FORMATTING, fallbackFontSizeRef.current);
        }

        publishFormatState(editor, onFormatStateChange);

        return true;
      }
    },
    onFocus: ({ editor }) => {
      focusedEditorId = editorId;
      publishFormatState(editor, onFormatStateChange);
    },
    onSelectionUpdate: ({ editor }) => {
      if (focusedEditorId !== editorId) {
        return;
      }

      publishFormatState(editor, onFormatStateChange);
    },
    onUpdate: ({ editor }) => {
      const richContent = editor.getJSON();

      if (focusedEditorId === editorId) {
        publishFormatState(editor, onFormatStateChange);
      }

      onChange?.({
        content: editor.getText({ blockSeparator: "\n" }),
        richContent: hasRichFormatting(richContent) ? richContent : undefined
      });
    }
  });

  useEffect(() => {
    if (!editor || editor.isFocused) {
      return;
    }

    editor.commands.setContent(editorContent, { emitUpdate: false });
  }, [editor, editorContent]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    function handleDocumentFocusOrMouseDown(event: FocusEvent | globalThis.MouseEvent) {
      const target = event.target instanceof Element ? event.target : null;

      if (
        target
        && (
          wrapperRef.current?.contains(target)
          || target.closest("[data-note-format-toolbar]")
          || target.closest("[data-note-context-menu]")
        )
      ) {
        return;
      }

      clearFocusedFormatState(editorId);
      onFormatStateChange?.(getInactiveRichTextFormatState());
    }

    document.addEventListener("focusin", handleDocumentFocusOrMouseDown, true);
    document.addEventListener("mousedown", handleDocumentFocusOrMouseDown, true);

    return () => {
      document.removeEventListener("focusin", handleDocumentFocusOrMouseDown, true);
      document.removeEventListener("mousedown", handleDocumentFocusOrMouseDown, true);
    };
  }, [editor, editorId, onFormatStateChange]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    function handleWindowFocus() {
      if (editor?.isFocused && focusedEditorId === editorId) {
        publishFormatState(editor, onFormatStateChange);
      }
    }

    function handleWindowBlur() {
      clearFocusedFormatState(editorId);
      onFormatStateChange?.(getInactiveRichTextFormatState());
    }

    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [editor, editorId, onFormatStateChange]);

  useEffect(() => {
    return window.api.menu.onMenuRichTextFormat((command) => {
      if (!editor || focusedEditorId !== editorId) {
        return;
      }

      showFontSizeFeedback(applyRichTextFormatCommand(editor, command, props.fontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE));
      publishFormatState(editor, onFormatStateChange);
    });
  }, [editor, editorId, onFormatStateChange, props.fontSize, showFontSizeFeedback]);

  useEffect(() => {
    if (!editor || !formatActionRequest) {
      return;
    }

    focusedEditorId = editorId;
    showFontSizeFeedback(applyRichTextFormatCommand(editor, formatActionRequest.command, props.fontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE));
    publishFormatState(editor, onFormatStateChange);
    onFormatActionRequestHandled?.(formatActionRequest.id);
  }, [editor, editorId, formatActionRequest, onFormatActionRequestHandled, onFormatStateChange, props.fontSize, showFontSizeFeedback]);

  useEffect(() => {
    return () => {
      if (fontSizeFeedbackTimer.current !== undefined) {
        window.clearTimeout(fontSizeFeedbackTimer.current);
      }

      clearFocusedFormatState(editorId);
      onFormatStateChange?.(getInactiveRichTextFormatState());
    };
  }, [editorId, onFormatStateChange]);

  function handleWrapperMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (!editor || (event.target instanceof Element && event.target.closest(".ProseMirror"))) {
      return;
    }

    event.preventDefault();
    focusedEditorId = editorId;
    editor.commands.focus(editor.isEmpty ? "start" : "end");
  }

  return (
    <div className={styles.wrapper} onMouseDown={handleWrapperMouseDown} ref={wrapperRef} style={editorStyle}>
      <EditorContent className={styles.editor} editor={editor} />
      {fontSizeFeedbackLabel && (
        <div className={styles.fontSizeFeedback} aria-live="polite">
          {fontSizeFeedbackLabel}
        </div>
      )}
    </div>
  );
}

export default NoteRichTextEditor;
