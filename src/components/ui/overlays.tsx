'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/* ==========================================================================
   1. Modal (Native <dialog> with showModal(), light-dismiss & scroll-contain)
   ========================================================================== */
export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);

    let cleanupLightDismiss: (() => void) | undefined;
    if (
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype)
    ) {
      const handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isInside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (isInside) return;
        dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
      cleanupLightDismiss = () =>
        dialog.removeEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (cleanupLightDismiss) cleanupLightDismiss();
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      aria-labelledby={titleId}
      className={cn(
        'w-[calc(100%-2rem)] rounded-xl bg-surface text-text-primary border border-border shadow-overlay p-0 m-auto',
        maxWidthClass
      )}
    >
      <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-border bg-surface sticky top-0 z-10">
        <div className="min-w-0">
          <h2
            id={titleId}
            className="text-sm font-semibold text-text-primary tracking-tight"
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-text-secondary mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close modal"
          className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 max-h-[82vh] overflow-y-auto">{children}</div>
    </dialog>
  );
}

/* ==========================================================================
   2. Drawer (Slide-over panel using native modal <dialog>)
   ========================================================================== */
export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  widthClass?: string;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  side = 'right',
  widthClass = 'w-80 max-w-[85vw]',
  children,
}: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    const handleBackdropClick = (e: MouseEvent) => {
      if (e.target === dialog) {
        dialog.close();
      }
    };
    dialog.addEventListener('click', handleBackdropClick);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      aria-labelledby={titleId}
      className={cn(
        'fixed inset-y-0 m-0 h-[100dvh] max-h-none bg-surface text-text-primary border-border shadow-overlay p-0 overflow-hidden',
        side === 'left'
          ? 'left-0 right-auto border-r'
          : 'right-0 left-auto border-l',
        widthClass
      )}
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between gap-3 px-4 h-14 border-b border-border shrink-0">
          <h2 id={titleId} className="text-sm font-semibold text-text-primary">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close drawer"
            autoFocus
            className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </dialog>
  );
}

/* ==========================================================================
   3. Confirmation Dialog (Safe default autofocus on Cancel)
   ========================================================================== */
export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      const result = dialog.returnValue;
      dialog.returnValue = '';
      if (result === 'confirm') {
        onConfirm();
      }
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose, onConfirm]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      aria-labelledby={titleId}
      className="w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface text-text-primary border border-border shadow-overlay p-5 m-auto"
    >
      <div className="flex items-start gap-3">
        {destructive && (
          <div className="w-9 h-9 rounded-lg bg-danger-soft text-danger flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        )}
        <div className="space-y-1.5">
          <h2 id={titleId} className="text-sm font-semibold text-text-primary">
            {title}
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      <form method="dialog" className="flex items-center justify-end gap-2 mt-5">
        <Button type="submit" value="cancel" variant="secondary" size="sm" autoFocus>
          {cancelLabel}
        </Button>
        <Button
          type="submit"
          value="confirm"
          variant={destructive ? 'danger' : 'primary'}
          size="sm"
        >
          {confirmLabel}
        </Button>
      </form>
    </dialog>
  );
}

/* ==========================================================================
   4. Dropdown Menu (Keyboard-navigable, Escape & outside-click dismiss)
   ========================================================================== */
export interface DropdownProps {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    triggerRef: React.RefObject<HTMLButtonElement | null>;
    ariaProps: {
      'aria-haspopup': 'menu';
      'aria-expanded': boolean;
      'aria-controls': string;
    };
  }) => React.ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
  children: (close: () => void) => React.ReactNode;
}

export function Dropdown({
  trigger,
  align = 'right',
  widthClass = 'w-56',
  children,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  const close = () => {
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      {trigger({
        open,
        toggle: () => setOpen((p) => !p),
        triggerRef,
        ariaProps: {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': menuId,
        },
      })}

      {open && (
        <div
          id={menuId}
          role="menu"
          className={cn(
            'absolute top-full mt-1.5 z-50 rounded-lg bg-surface border border-border shadow-overlay py-1 text-[13px] text-text-primary',
            align === 'right' ? 'right-0' : 'left-0',
            widthClass
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   5. Tooltip (WCAG 1.4.13 compliant: hover/focus, Esc dismissible)
   ========================================================================== */
export interface TooltipProps {
  content: string;
  children: React.ReactElement<{
    'aria-describedby'?: string;
    onMouseEnter?: React.MouseEventHandler;
    onMouseLeave?: React.MouseEventHandler;
    onFocus?: React.FocusEventHandler;
    onBlur?: React.FocusEventHandler;
    onKeyDown?: React.KeyboardEventHandler;
  }>;
  side?: 'top' | 'bottom';
}

export function Tooltip({ content, children, side = 'bottom' }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  const child = React.cloneElement(children, {
    'aria-describedby': visible ? tooltipId : undefined,
    onMouseEnter: (e) => {
      setVisible(true);
      children.props.onMouseEnter?.(e);
    },
    onMouseLeave: (e) => {
      setVisible(false);
      children.props.onMouseLeave?.(e);
    },
    onFocus: (e) => {
      setVisible(true);
      children.props.onFocus?.(e);
    },
    onBlur: (e) => {
      setVisible(false);
      children.props.onBlur?.(e);
    },
    onKeyDown: (e) => {
      if (e.key === 'Escape') setVisible(false);
      children.props.onKeyDown?.(e);
    },
  });

  return (
    <span className="relative inline-flex">
      {child}
      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'absolute left-1/2 -translate-x-1/2 z-50 px-2 py-1 text-[11px] font-medium whitespace-nowrap rounded-md bg-text-primary text-surface shadow-sm pointer-events-none',
            side === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
