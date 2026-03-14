import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { CollapsibleText } from './CollapsibleText';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';

interface AlertOptions {
  title: string;
  message: string;
  confirmText?: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
}

interface DialogContextValue {
  showAlert: (options: AlertOptions) => Promise<void>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
}

type DialogRequest = {
  type: 'alert' | 'confirm';
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  resolve: (value: boolean) => void;
} | null;

const DialogContext = createContext<DialogContextValue | null>(null);

export const useDialog = (): DialogContextValue => {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within DialogProvider');
  }
  return context;
};

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<DialogRequest>(null);

  const closeDialog = useCallback((result: boolean) => {
    setDialog((current) => {
      if (!current) {
        return current;
      }
      current.resolve(result);
      return null;
    });
  }, []);

  const showConfirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> =>
      new Promise((resolve) => {
        setDialog({
          type: 'confirm',
          title: options.title,
          message: options.message,
          confirmText: options.confirmText || t('common.confirm'),
          cancelText: options.cancelText || t('common.cancel'),
          resolve,
        });
      }),
    [t],
  );

  const showAlert = useCallback(
    async (options: AlertOptions): Promise<void> => {
      await new Promise<boolean>((resolve) => {
        setDialog({
          type: 'alert',
          title: options.title,
          message: options.message,
          confirmText: options.confirmText || t('common.ok'),
          cancelText: '',
          resolve,
        });
      });
    },
    [t],
  );

  const contextValue = useMemo(() => ({ showAlert, showConfirm }), [showAlert, showConfirm]);

  return (
    <DialogContext.Provider value={contextValue}>
      {children}

      {dialog && (
        <AlertDialog open={Boolean(dialog)} onOpenChange={(open) => !open && closeDialog(false)}>
          <AlertDialogContent className="p-0 overflow-hidden">
            <AlertDialogHeader className="px-6 pt-6 pb-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 h-9 w-9 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <AlertDialogTitle className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {dialog.title}
                  </AlertDialogTitle>
                  <CollapsibleText
                    text={dialog.message}
                    className="text-sm text-zinc-600 dark:text-zinc-300"
                    textClassName="whitespace-pre-wrap break-words"
                    detailsContentClassName="max-h-72 overflow-y-auto pr-1 text-xs font-mono"
                    collapsedMaxChars={1200}
                    collapsedMaxLines={14}
                  />
                </div>
              </div>
            </AlertDialogHeader>
            <AlertDialogFooter className="px-6 pb-5 pt-2 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              {dialog.type === 'confirm' && (
                <AlertDialogCancel asChild>
                  <Button variant="ghost" onClick={() => closeDialog(false)}>
                    {dialog.cancelText}
                  </Button>
                </AlertDialogCancel>
              )}
              <AlertDialogAction asChild>
                <Button
                  onClick={() => closeDialog(true)}
                  variant={dialog.type === 'confirm' ? 'destructive' : 'primary'}
                >
                  {dialog.confirmText}
                </Button>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </DialogContext.Provider>
  );
};
