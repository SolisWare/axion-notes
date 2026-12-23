/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 *
 * @author Michael Polowczuk
 */
import { useId } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogProps, DialogTitle, Theme } from "@mui/material";
import { makeStyles } from "@mui/styles";
import { useTranslation } from "react-i18next";
import { getAppColors } from "../theme/AppColors";
import { SystemTheme } from "../theme/SystemTheme";
import { AppColorStyleProps } from "../types/appColorTypes";

type ConfirmationDialogProps = {
  theme: SystemTheme;
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmColor?: "error" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
};

enum DialogCloseReason {
  backdropClick = "backdropClick",
  escapeKeyDown = "escapeKeyDown"
}

const useStyles = makeStyles<Theme, AppColorStyleProps>((_theme: Theme) => ({
  backdrop: {
    backgroundColor: ({ appColors }) => appColors.DIALOG_BACKDROP + " !important",
  },
  dialogPaper: {
    backgroundColor: ({ appColors }) => appColors.DIALOG_BACKGROUND,
  },
  title: {
    backgroundColor: ({ appColors }) => appColors.DIALOG_BACKGROUND,
    color: ({ appColors }) => appColors.DIALOG_TITLE_TEXT,
  },
  content: {
    backgroundColor: ({ appColors }) => appColors.DIALOG_BACKGROUND,
  },
  actions: {
    backgroundColor: ({ appColors }) => appColors.DIALOG_BACKGROUND,
  },
  message: {
    color: ({ appColors }) => appColors.DIALOG_TEXT + " !important",
  },
  cancelButton: {
    color: ({ appColors }) => appColors.DIALOG_CANCEL_TEXT + " !important",
  },
}));

function ConfirmationDialog(props: ConfirmationDialogProps) {
  const titleId = useId();
  const messageId = useId();
  const { t } = useTranslation();
  const appColors = getAppColors(props.theme);
  const classes = useStyles({ appColors });

  const handleClose: DialogProps["onClose"] = (_event, reason) => {
    if (reason === DialogCloseReason.backdropClick) {
      return;
    }
    props.onCancel();
  };

  return(
    <Dialog
      aria-describedby={messageId}
      aria-labelledby={titleId}
      open={props.open}
      onClose={handleClose}
      classes={{ paper: classes.dialogPaper }}
      BackdropProps={{ classes: { root: classes.backdrop } }}
    >
      <DialogTitle className={classes.title} id={titleId}>{props.title}</DialogTitle>
      <DialogContent className={classes.content}>
        <DialogContentText className={classes.message} id={messageId}>{props.message}</DialogContentText>
      </DialogContent>
      <DialogActions className={classes.actions}>
        <Button autoFocus className={classes.cancelButton} onClick={props.onCancel}>
          {props.cancelLabel ?? t("cancel")}
        </Button>
        <Button onClick={props.onConfirm} color={props.confirmColor ?? "error"} variant="contained">
          {props.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default ConfirmationDialog;
