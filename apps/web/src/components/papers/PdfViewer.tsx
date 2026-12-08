"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { Download, Minus, Plus, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import LogoLoader from "@/components/common/LogoLoader";
import { getPaperBytes } from "@/lib/api-client";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; doc: PDFDocumentProxy };

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.5;

let workerPort: Worker | null = null;
async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerPort) {
    workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
    pdfjs.GlobalWorkerOptions.workerPort = workerPort;
  }
  return pdfjs;
}

/** One page, drawn when it scrolls near the viewport. */
function PdfPage({
  doc,
  pageNumber,
  width,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  width: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [aspect, setAspect] = useState(1.414); // A4 until the page says otherwise

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || width <= 0) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    doc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      setAspect(base.height / base.width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (width / base.width) * dpr });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = page.render({ canvas, viewport });
      task.promise.catch(() => undefined);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, visible, width]);

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto bg-white shadow-md"
      style={{ width, height: width * aspect }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full select-none"
        aria-label={`Page ${pageNumber}`}
      />
    </div>
  );
}

interface Props {
  /** Mount the viewer only while it is open. */
  paperId: string;
  title: string;
  onClose: () => void;
  /** Called when the reader asks to save a copy (that lives in the app). */
  onWantDownload: () => void;
  onOpened?: () => void;
}

/**
 * In-page, read-only paper viewer. Pages are drawn onto canvases with pdf.js,
 * so there is no browser PDF toolbar, no file URL and no save/print button.
 * Downloading is an app feature. This deters casual saving; it is not DRM.
 */
export default function PdfViewer({ paperId, title, onClose, onWantDownload, onOpened }: Props) {
  const [state, setState] = useState<Load>({ status: "loading" });
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    Promise.all([loadPdfJs(), getPaperBytes(paperId)])
      .then(([pdfjs, bytes]) => {
        if (cancelled) throw new Error("cancelled");
        const t = pdfjs.getDocument({ data: new Uint8Array(bytes) });
        task = t;
        return t.promise;
      })
      .then((doc) => {
        if (!cancelled) setState({ status: "ready", doc });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setState({
            status: "error",
            message: err instanceof Error ? err.message : "Could not open paper",
          });
      });
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [paperId]);

  const ready = state.status === "ready";
  useEffect(() => {
    if (ready) onOpened?.();
  }, [ready, onOpened]);

  // Fit pages to the scroll area's width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setContainerWidth(el.clientWidth));
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [paperId, state.status]);

  // Block the save/print shortcuts while open; send them to the app instead.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === "s" || k === "p")) {
        e.preventDefault();
        onWantDownload();
      }
    };
    document.documentElement.classList.add("pdf-viewer-open");
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.documentElement.classList.remove("pdf-viewer-open");
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onWantDownload]);

  const pageWidth = Math.max(0, Math.min(containerWidth - 32, 900) * zoom);
  const numPages = state.status === "ready" ? state.doc.numPages : 0;

  return (
    <Dialog open onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-gray-900/80" aria-hidden="true" />
      <DialogPanel
        className="fixed inset-0 flex flex-col bg-[#3A3F47] sm:inset-4 sm:overflow-hidden sm:rounded-2xl"
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-2 border-b border-black/20 bg-[#2B2F35] px-3 py-2 text-white sm:px-4">
          <DialogTitle className="min-w-0 flex-1 truncate font-montserrat text-sm font-semibold sm:text-base">
            {title}
            {numPages > 0 && (
              <span className="ml-2 font-normal text-white/60">
                {numPages} {numPages === 1 ? "page" : "pages"}
              </span>
            )}
          </DialogTitle>
          <div className="hidden items-center rounded-lg bg-white/10 sm:flex">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.2).toFixed(1)))}
              disabled={zoom <= MIN_ZOOM}
              className="rounded-l-lg p-2 hover:bg-white/10 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Zoom out</span>
            </button>
            <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.2).toFixed(1)))}
              disabled={zoom >= MAX_ZOOM}
              className="rounded-r-lg p-2 hover:bg-white/10 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Zoom in</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onWantDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 font-montserrat text-xs font-semibold text-white hover:opacity-90 sm:text-sm"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Download in the app</span>
            <span className="sm:hidden">Get app</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Close</span>
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-auto overscroll-contain py-4">
          {state.status === "loading" ? (
            <div className="flex h-full items-center justify-center">
              <LogoLoader size={56} label="Opening paper" />
            </div>
          ) : state.status === "error" ? (
            <p role="alert" className="px-6 py-16 text-center text-white/80">
              {state.message}
            </p>
          ) : (
            <div className="flex flex-col items-center gap-4 px-4">
              {Array.from({ length: numPages }, (_, i) => (
                <PdfPage key={i} doc={state.doc} pageNumber={i + 1} width={pageWidth} />
              ))}
              <div className="mb-4 mt-2 max-w-md rounded-xl bg-white/10 px-5 py-4 text-center text-sm text-white/90">
                Want this paper offline?{" "}
                <button type="button" onClick={onWantDownload} className="font-semibold underline">
                  Download it in the MyExamHub app
                </button>
              </div>
            </div>
          )}
        </div>
      </DialogPanel>
    </Dialog>
  );
}
