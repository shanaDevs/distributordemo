'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, X, Download, Printer } from 'lucide-react';

interface InvoicePdfViewerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pdfBlob: Blob | null;
  invoiceNo: string;
  title?: string;
  loading?: boolean;
  onClose?: () => void;
}

export function InvoicePdfViewerDialog({
  open,
  onOpenChange,
  pdfBlob,
  invoiceNo,
  title,
  loading = false,
  onClose,
}: InvoicePdfViewerDialogProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const revokeUrl = useCallback(() => {
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
      setBlobUrl(null);
    }
  }, [blobUrl]);

  useEffect(() => {
    if (pdfBlob && open) {
      const url = URL.createObjectURL(pdfBlob);
      setBlobUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    }
    if (!open) {
      revokeUrl();
    }
  }, [pdfBlob, open]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        revokeUrl();
        onClose?.();
      }
      onOpenChange(next);
    },
    [onOpenChange, onClose, revokeUrl]
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-[95vw] lg:max-w-7xl w-[calc(100%-1rem)] h-[95vh] flex flex-col gap-0 p-0 border border-border bg-card overflow-hidden shadow-2xl rounded-2xl"
        showCloseButton={false}
        onPointerDownOutside={() => handleOpenChange(false)}
        onEscapeKeyDown={() => handleOpenChange(false)}
      >
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 10 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex flex-col h-full relative"
          >
            {/* Header */}
            <DialogHeader className="shrink-0 px-6 py-4 border-b border-border bg-card relative z-10 flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-border">
                  <FileText className="w-5 h-5 text-slate-700 dark:text-slate-200" />
                </div>
                <DialogTitle className="text-xl font-bold text-foreground">
                  {title ?? `Invoice ${invoiceNo}`}
                </DialogTitle>
              </div>
              <div className="flex items-center gap-2">
                {blobUrl && !loading && (
                  <>
                    <Button
                      onClick={() => {
                        const iframe = document.querySelector('iframe');
                        if (iframe && iframe.contentWindow) {
                          iframe.contentWindow.print();
                        }
                      }}
                      className="h-9 px-3 rounded-xl border border-slate-800 text-sm font-medium bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-2 animate-in fade-in zoom-in duration-200"
                    >
                      <Printer className="w-4 h-4 animate-pulse" />
                      <span>Print / Save as PDF</span>
                    </Button>
                    <a
                      href={blobUrl}
                      download={`${invoiceNo}.html`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span className="hidden sm:inline">Download HTML</span>
                    </a>
                  </>
                )}
                <Button
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  className="h-9 px-3 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 flex items-center gap-2 transition-colors"
                >
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </Button>
              </div>
            </DialogHeader>
            
            {/* Viewer body */}
            <div className="flex-1 min-h-0 relative bg-zinc-950/5 dark:bg-zinc-950/50">
              {loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
                  <Loader2 className="w-12 h-12 text-slate-600 animate-spin mb-4" />
                  <p className="text-lg font-bold text-foreground">Loading Document...</p>
                </div>
              )}
              
              {!loading && blobUrl && (
                <>
                  <iframe
                    src={`${blobUrl}#view=FitH`}
                    title={`Invoice ${invoiceNo}`}
                    className="hidden sm:block w-full h-full border-0 rounded-b-2xl shadow-inner"
                  />
                  <div className="sm:hidden absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                    <FileText className="w-16 h-16 text-slate-400" />
                    <p className="text-sm text-muted-foreground">PDF preview is not available on mobile.</p>
                    <a
                      href={blobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white font-semibold text-sm"
                    >
                      <Download className="w-4 h-4" /> Open PDF
                    </a>
                  </div>
                </>
              )}
              
              {!loading && !blobUrl && !pdfBlob && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground/50">
                  <FileText className="w-24 h-24 mb-4 opacity-20" />
                  <p className="text-lg font-medium">Document Unavailable</p>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
