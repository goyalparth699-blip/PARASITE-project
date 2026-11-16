/**
 * PARASITE — In-App Document Preview Viewer
 * ==========================================
 * Embedded, interactive document preview component:
 * - PDFs: embedded inline PDF viewer with browser controls
 * - Images: interactive zoomable image canvas
 * - Plain text: clean monospace preview
 * - Unsupported formats: clear explanatory notice with download action
 */

"use client";

import { useState } from "react";
import {
  Download,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  FileQuestion,
  FileText,
  AlertCircle,
  Eye,
} from "lucide-react";
import { getPreviewUrl, getDownloadUrl } from "@/lib/api";
import type { Document } from "@/types";

interface DocumentPreviewViewerProps {
  document: Document;
}

export function DocumentPreviewViewer({ document: doc }: DocumentPreviewViewerProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [imgError, setImgError] = useState(false);

  const previewUrl = getPreviewUrl(doc.id);
  const downloadUrl = getDownloadUrl(doc.id);

  // Determine file format
  const filename = doc.stored_filename || doc.original_filename || "";
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const mime = (doc.mime_type || "").toLowerCase();

  const isPdf = ext === "pdf" || mime.includes("pdf");
  const isImage =
    ["png", "jpg", "jpeg", "webp", "gif"].includes(ext) ||
    mime.includes("image");
  const isText = ext === "txt" || mime.includes("text/plain");
  const isDocx = ext === "docx" || ext === "doc" || mime.includes("word");

  const handleZoomIn = () => setZoomLevel((z) => Math.min(z + 25, 250));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(z - 25, 50));
  const handleResetZoom = () => setZoomLevel(100);

  return (
    <div className="flex h-full flex-col rounded-xl border border-white/[0.08] bg-[#0d0e15] overflow-hidden">
      {/* ── Viewer Toolbar ────────────────────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-indigo-400" />
          <span className="text-xs font-semibold text-white/80 uppercase tracking-wider">
            Document Preview
          </span>
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono font-medium text-white/50 uppercase">
            {ext || "FILE"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Zoom controls for images */}
          {isImage && (
            <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-1 py-0.5 text-xs text-white/70">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomLevel <= 50}
                className="rounded p-1 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 font-mono text-[11px] text-white/60">
                {zoomLevel}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomLevel >= 250}
                className="rounded p-1 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="rounded p-1 hover:bg-white/[0.08] hover:text-white"
                title="Reset Zoom"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Open in new tab */}
          {(isPdf || isImage || isText) && (
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-white/70 hover:bg-white/[0.06] hover:text-white transition-colors"
              title="Open full preview in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open Tab</span>
            </a>
          )}

          {/* Download button */}
          <a
            href={downloadUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/90 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
            title="Download original file"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </a>
        </div>
      </div>

      {/* ── Main Preview Canvas ───────────────────────────────────────── */}
      <div className="relative flex-1 bg-black/40 min-h-[500px] flex items-center justify-center overflow-auto">
        {/* Case 1: PDF Viewer */}
        {isPdf && (
          <div className="h-full w-full">
            <object
              data={previewUrl}
              type="application/pdf"
              className="h-full w-full min-h-[600px] border-0"
            >
              <iframe
                src={previewUrl}
                title="PDF Preview"
                className="h-full w-full min-h-[600px] border-0"
              >
                <div className="flex h-full flex-col items-center justify-center p-8 text-center text-xs text-white/50">
                  <p>Your browser could not embed this PDF directly.</p>
                  <a
                    href={downloadUrl}
                    download
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-500"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF
                  </a>
                </div>
              </iframe>
            </object>
          </div>
        )}

        {/* Case 2: Image Viewer */}
        {isImage && !imgError && (
          <div className="flex h-full w-full items-center justify-center p-4 overflow-auto">
            <img
              src={previewUrl}
              alt={doc.original_filename}
              onError={() => setImgError(true)}
              style={{
                width: `${zoomLevel}%`,
                maxWidth: zoomLevel <= 100 ? "100%" : "none",
                maxHeight: zoomLevel <= 100 ? "100%" : "none",
                objectFit: "contain",
                transition: "width 0.15s ease",
              }}
              className="rounded shadow-2xl"
            />
          </div>
        )}

        {/* Case 3: Plain Text */}
        {isText && (
          <div className="h-full w-full p-6 overflow-auto">
            <pre className="font-mono text-xs leading-relaxed text-white/80 whitespace-pre-wrap break-words bg-black/50 p-4 rounded-lg border border-white/[0.05]">
              {doc.extracted_text || "No text content stored."}
            </pre>
          </div>
        )}

        {/* Case 4: Unsupported Format (e.g. DOCX, ZIP, etc.) */}
        {(isDocx || (!isPdf && !isImage && !isText) || imgError) && (
          <div className="flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
            <div className="mb-4 rounded-2xl bg-white/[0.04] p-5 border border-white/[0.08]">
              <FileQuestion className="h-10 w-10 text-white/40" />
            </div>
            <h4 className="text-base font-semibold text-white">
              Preview isn't available for this file type ({ext ? `.${ext}` : "file"})
            </h4>
            <p className="mt-2 text-xs text-white/40 leading-relaxed">
              {isDocx
                ? "Word documents (.docx) cannot be previewed in the web browser. You can download the file to view it in Microsoft Word or Pages."
                : "This file format does not support direct in-browser rendering. You can download the original file to view it on your computer."}
            </p>
            <div className="mt-6 flex items-center gap-3">
              <a
                href={downloadUrl}
                download
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shadow-sm transition-colors"
              >
                <Download className="h-4 w-4" />
                Download Original File
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
