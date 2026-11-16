"use client";

import { useState, useRef, DragEvent, ChangeEvent } from "react";
import { Upload, X, CheckCircle2, AlertTriangle, AlertCircle, FileText } from "lucide-react";
import { uploadDocument, ApiError } from "@/lib/api";
import { formatFileSize } from "@/lib/utils";
import type { DocumentUploadResponse } from "@/types";

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: (response: DocumentUploadResponse) => void;
}

export function UploadModal({ isOpen, onClose, onUploaded }: UploadModalProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocumentUploadResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDrag = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file: File) => {
    setError(null);
    setResult(null);
    // Client-side quick check
    if (file.size > 25 * 1024 * 1024) {
      setError(`File size exceeds 25 MB limit (${formatFileSize(file.size)}).`);
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async () => {
    if (!selectedFile) return;

    setUploading(true);
    setError(null);

    try {
      const resp = await uploadDocument(selectedFile);
      setResult(resp);
      onUploaded(resp);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("An unexpected error occurred during upload.");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setError(null);
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#121215] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
          <div>
            <h3 className="text-lg font-semibold text-white">Upload Document</h3>
            <p className="text-xs text-white/40 mt-0.5">
              Deterministic validation, SHA-256 deduplication & organization
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/40 hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="py-4 space-y-4">
          {!result && (
            <>
              {/* Drag and Drop Box */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-white/[0.12] bg-white/[0.02] hover:border-white/[0.24] hover:bg-white/[0.04]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileInput}
                  accept=".pdf,.png,.jpg,.jpeg,.tiff,.tif,.txt,.docx"
                />
                <div className="rounded-full bg-indigo-500/10 p-4 mb-3">
                  <Upload className="h-6 w-6 text-indigo-400" />
                </div>
                <p className="text-sm font-medium text-white/90">
                  {selectedFile ? selectedFile.name : "Click to browse or drop file here"}
                </p>
                <p className="text-xs text-white/40 mt-1">
                  Supported formats: PDF, PNG, JPG, TIFF, TXT, DOCX (Max 25 MB)
                </p>
                {selectedFile && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1 text-xs text-white/70">
                    <FileText className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{formatFileSize(selectedFile.size)}</span>
                  </div>
                )}
              </div>

              {/* Error Alert */}
              {error && (
                <div className="flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                  <div>
                    <span className="font-semibold">Upload failed: </span>
                    {error}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Result view */}
          {result && (
            <div className="space-y-4">
              {result.is_duplicate ? (
                <div className="rounded-xl border border-purple-500/20 bg-purple-500/10 p-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-purple-400 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-purple-300">
                        Exact Duplicate Detected
                      </h4>
                      <p className="text-xs text-white/60 mt-1">
                        {result.message}
                      </p>
                      <div className="mt-3 space-y-1 text-xs font-mono text-white/40 bg-black/40 p-2.5 rounded-lg border border-white/[0.05]">
                        <p>Duplicate of ID: {result.duplicate_of_id}</p>
                        <p>SHA-256: {result.document.sha256_hash?.slice(0, 24)}…</p>
                        <p>Stored at: {result.document.file_path}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-emerald-300">
                        Document Ingested Successfully
                      </h4>
                      <p className="text-xs text-white/60 mt-1">
                        {result.message}
                      </p>
                      <div className="mt-3 space-y-1 text-xs font-mono text-white/40 bg-black/40 p-2.5 rounded-lg border border-white/[0.05]">
                        <p>Stored Filename: {result.document.stored_filename}</p>
                        <p>Path: {result.document.file_path}</p>
                        <p>Status: {result.document.status}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.06]">
          {result ? (
            <>
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 text-xs font-medium text-white/70 hover:text-white rounded-lg transition-colors"
              >
                Upload Another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm transition-colors"
              >
                Done
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={uploading}
                className="px-4 py-2 text-xs font-medium text-white/70 hover:text-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!selectedFile || uploading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:pointer-events-none rounded-lg shadow-sm transition-colors"
              >
                {uploading ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                    Processing Pipeline…
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    Ingest & Process
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
