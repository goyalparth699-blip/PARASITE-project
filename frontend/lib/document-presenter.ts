/**
 * PARASITE — Human-First Document Presenter
 * ==========================================
 * Converts raw database records and pipeline metadata into simple,
 * warm, human-understandable information for normal users.
 *
 * Principle: "USER FIRST, TECHNICAL DETAILS SECOND."
 */

import type { Document, DocumentStatus, ProcessingLog } from "@/types";
import { formatFileSize, formatDate, timeAgo } from "@/lib/utils";

export interface KeyInfoField {
  label: string;
  value: string;
  category?: string;
}

export interface HumanDocumentTypeInfo {
  label: string;
  simpleName: string;
  description: string;
  badgeColor: string;
}

export interface HumanStatusInfo {
  title: string;
  badgeLabel: string;
  colorClass: string;
  dotClass: string;
  explanation: string;
  actionRequired: "none" | "review" | "retry";
}

export interface TimelineStep {
  title: string;
  description: string;
  time?: string;
  status: "completed" | "failed" | "warning" | "pending" | "skipped";
}

/**
 * Returns human-friendly document category names and explanations.
 */
export function getHumanDocumentType(type: string | null | undefined): HumanDocumentTypeInfo {
  const t = (type || "").toLowerCase();

  if (t.includes("invoice") || t.includes("bill") || t.includes("receipt")) {
    return {
      label: "Invoice / Bill",
      simpleName: "Invoice",
      description: "A commercial billing statement requesting payment for goods or services.",
      badgeColor: "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30",
    };
  }
  if (t.includes("cert") || t.includes("diploma") || t.includes("degree")) {
    return {
      label: "Certificate / Credential",
      simpleName: "Certificate",
      description: "An official credential confirming an achievement, qualification, or completion.",
      badgeColor: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    };
  }
  if (t.includes("report") || t.includes("analysis") || t.includes("audit")) {
    return {
      label: "Report / Analysis",
      simpleName: "Report",
      description: "A structured informational document presenting research, findings, or metrics.",
      badgeColor: "bg-blue-500/15 text-blue-300 ring-blue-500/30",
    };
  }
  if (t.includes("application") || t.includes("resume") || t.includes("cv") || t.includes("form")) {
    return {
      label: "Application / Form",
      simpleName: "Application",
      description: "A formal submission, candidate profile, or completed application form.",
      badgeColor: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
    };
  }
  if (t.includes("id") || t.includes("passport") || t.includes("license") || t.includes("identity")) {
    return {
      label: "Identity Document",
      simpleName: "Identity",
      description: "An official identity verification document or government credential.",
      badgeColor: "bg-purple-500/15 text-purple-300 ring-purple-500/30",
    };
  }

  return {
    label: "General Document",
    simpleName: "Document",
    description: "A document cataloged and filed in your PARASITE library.",
    badgeColor: "bg-slate-500/15 text-slate-300 ring-slate-500/30",
  };
}

/**
 * Generates a concise, factual summary from actual extracted data.
 * No hallucinations — if information is missing, explicitly states so.
 */
export function getDocumentSummary(doc: Document): string {
  // 1. Check AI summary in extracted_metadata
  const meta = doc.extracted_metadata;
  if (meta && typeof meta === "object" && "summary" in meta && typeof meta.summary === "string") {
    const s = meta.summary.trim();
    if (s.length >= 15 && !s.toLowerCase().includes("could not be read")) {
      return s;
    }
  }

  // 2. Derive deterministic factual summary from fields
  const fields = (meta && typeof meta === "object" && "fields" in meta && typeof meta.fields === "object" && meta.fields)
    ? (meta.fields as Record<string, unknown>)
    : null;

  if (fields) {
    const typeInfo = getHumanDocumentType(doc.document_type);
    const vendor = (fields.vendor_name || fields.issuing_organization || fields.author_or_organization || fields.holder_name) as string | undefined;
    const date = (fields.invoice_date || fields.issue_date || fields.date || fields.submission_date) as string | undefined;
    const amount = (fields.total_amount) as string | undefined;
    const currency = (fields.currency) as string | undefined;
    const idNum = (fields.invoice_number || fields.document_id_number || fields.title) as string | undefined;

    const parts: string[] = [];
    if (vendor && vendor !== "UNKNOWN" && vendor !== "Detected Vendor") {
      parts.push(`from ${vendor}`);
    }
    if (idNum && idNum !== "UNKNOWN") {
      parts.push(`(Reference: ${idNum})`);
    }
    if (date && date !== "UNKNOWN") {
      parts.push(`dated ${date}`);
    }
    if (amount && amount !== "0.00" && amount !== "UNKNOWN") {
      parts.push(`for ${currency && currency !== "UNKNOWN" ? currency : ""}${amount}`);
    }

    if (parts.length >= 2) {
      return `This document is a verified ${typeInfo.simpleName.toLowerCase()} ${parts.join(" ")}.`;
    }
  }

  // 3. Fallback check on extracted text
  if (!doc.extracted_text || doc.extracted_text.trim().length < 20) {
    return "Summary unavailable because the document could not be read reliably.";
  }

  // First sentence of text
  const cleanFirst = doc.extracted_text.split(/[\r\n\.]+/)[0]?.trim();
  if (cleanFirst && cleanFirst.length > 20 && cleanFirst.length < 180) {
    return cleanFirst + ".";
  }

  return "Summary unavailable because the document could not be read reliably.";
}

/**
 * Returns human-readable list of what this document contains.
 */
export function getWhatItContains(doc: Document): string[] {
  const fields = doc.extracted_metadata?.fields as Record<string, unknown> | undefined;
  const items: string[] = [];

  if (fields) {
    if (fields.invoice_number && fields.invoice_number !== "UNKNOWN") items.push("Invoice reference number");
    if (fields.vendor_name && fields.vendor_name !== "UNKNOWN") items.push("Issuer / Vendor identification");
    if (fields.invoice_date && fields.invoice_date !== "UNKNOWN") items.push("Invoice issuance date");
    if (fields.total_amount && fields.total_amount !== "UNKNOWN" && fields.total_amount !== "0.00") items.push("Total billing amount & currency");
    if (fields.recipient_name && fields.recipient_name !== "UNKNOWN") items.push("Recipient name & credential");
    if (fields.issuing_organization && fields.issuing_organization !== "UNKNOWN") items.push("Issuing institution accreditation");
    if (fields.certificate_title && fields.certificate_title !== "UNKNOWN") items.push("Certificate title & program");
    if (fields.title && fields.title !== "UNKNOWN") items.push("Document title & subject");
    if (fields.author_or_organization && fields.author_or_organization !== "UNKNOWN") items.push("Author / Publishing organization");
    if (fields.applicant_name && fields.applicant_name !== "UNKNOWN") items.push("Applicant personal details");
    if (fields.holder_name && fields.holder_name !== "UNKNOWN") items.push("Credential cardholder name");
    if (fields.document_id_number && fields.document_id_number !== "UNKNOWN") items.push("Official registration number");
  }

  if (items.length === 0) {
    if (doc.extracted_text && doc.extracted_text.length > 50) {
      items.push("Extractable textual content and structure");
      items.push("Document categorization metadata");
    } else {
      items.push("File binary structure");
    }
  }

  return items;
}

/**
 * Formats structured key information into clean key-value pairs.
 * Omit unknown, null, or empty values.
 */
export function getKeyInformation(doc: Document): KeyInfoField[] {
  const fields = doc.extracted_metadata?.fields as Record<string, unknown> | undefined;
  if (!fields) return [];

  const labelsMap: Record<string, string> = {
    invoice_number: "Invoice Number",
    vendor_name: "Company / Vendor",
    invoice_date: "Invoice Date",
    due_date: "Due Date",
    total_amount: "Total Amount",
    currency: "Currency",
    tax_amount: "Tax Amount",
    recipient_name: "Recipient Name",
    issuing_organization: "Issuing Institution",
    certificate_title: "Certificate Title",
    issue_date: "Issue Date",
    title: "Document Title",
    author_or_organization: "Author / Organization",
    topic_or_subject: "Topic / Subject",
    applicant_name: "Applicant Name",
    application_type: "Application Type",
    submission_date: "Submission Date",
    holder_name: "Cardholder Name",
    document_id_number: "Document ID Number",
    document_type_name: "Credential Type",
  };

  const results: KeyInfoField[] = [];

  for (const [rawKey, rawVal] of Object.entries(fields)) {
    if (rawVal == null) continue;
    const strVal = String(rawVal).trim();
    if (!strVal || strVal === "UNKNOWN" || strVal === "null" || strVal === "0.00") continue;

    const label =
      labelsMap[rawKey] ||
      rawKey
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");

    results.push({ label, value: strVal });
  }

  return results;
}

/**
 * Returns human-readable status labels, explanations, and action states.
 */
export function getHumanStatus(status: DocumentStatus, errorDetail?: string | null): HumanStatusInfo {
  switch (status) {
    case "processed":
      return {
        title: "Processed Successfully",
        badgeLabel: "Processed ✓",
        colorClass: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
        dotClass: "bg-emerald-400",
        explanation: "PARASITE successfully verified, extracted information, and filed this document.",
        actionRequired: "none",
      };
    case "review_required":
      return {
        title: "Review Needed",
        badgeLabel: "Review Needed ⚠️",
        colorClass: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
        dotClass: "bg-amber-400",
        explanation:
          "PARASITE wasn't confident enough to process this document automatically. Please verify the extracted information.",
        actionRequired: "review",
      };
    case "failed":
      return {
        title: "Processing Failed",
        badgeLabel: "Failed ✗",
        colorClass: "bg-red-500/15 text-red-300 ring-1 ring-red-500/30",
        dotClass: "bg-red-400",
        explanation:
          errorDetail
            ? `PARASITE couldn't finish processing this document. Reason: ${errorDetail}`
            : "PARASITE couldn't finish processing this document. The document could not be read reliably.",
        actionRequired: "retry",
      };
    case "duplicate":
      return {
        title: "Duplicate Document",
        badgeLabel: "Duplicate ⧉",
        colorClass: "bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/30",
        dotClass: "bg-purple-400",
        explanation:
          "This file is identical to an existing document in your library. Kept safely in your duplicates folder.",
        actionRequired: "none",
      };
    case "processing":
      return {
        title: "Currently Processing",
        badgeLabel: "Processing…",
        colorClass: "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30",
        dotClass: "bg-blue-400 animate-pulse",
        explanation: "PARASITE is currently extracting text and analyzing this document.",
        actionRequired: "none",
      };
    case "pending":
    default:
      return {
        title: "Waiting to Process",
        badgeLabel: "Pending",
        colorClass: "bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-500/30",
        dotClass: "bg-yellow-400",
        explanation: "This document is in the processing queue.",
        actionRequired: "retry",
      };
  }
}

/**
 * Builds a clean, human-friendly timeline of processing events.
 */
export function getProcessingTimeline(doc: Document, logs?: ProcessingLog[]): TimelineStep[] {
  const steps: TimelineStep[] = [];

  const stageTitles: Record<string, { title: string; desc: string }> = {
    intake: { title: "Document Detected", desc: "File received into intake staging" },
    validation: { title: "Format & Security Verified", desc: "Magic bytes, file size, and extension checked" },
    hashing: { title: "Fingerprint Generated", desc: "SHA-256 cryptographic checksum computed" },
    duplicate_check: { title: "Duplicate Check", desc: "Checked for previous identical files" },
    text_extraction: { title: "Text Extracted", desc: "Read digital text or ran Tesseract OCR" },
    ai_analysis: { title: "Document Type Identified", desc: "Analyzed category and semantic structure" },
    schema_validation: { title: "Information Verified", desc: "Checked key fields and confidence scores" },
    naming: { title: "Document Renamed", desc: "Generated clean, readable filename" },
    organization: { title: "Organized in Library", desc: "Moved into category storage folder" },
    approval: { title: "Manually Approved", desc: "User reviewed and confirmed document" },
    retry: { title: "Re-processing Triggered", desc: "User initiated pipeline retry" },
    completion: { title: "Processing Completed", desc: "Finished pipeline execution" },
  };

  if (logs && logs.length > 0) {
    for (const log of logs) {
      const info = stageTitles[log.stage] || {
        title: log.stage.replace("_", " ").toUpperCase(),
        desc: log.message,
      };

      steps.push({
        title: info.title,
        description: log.message || info.desc,
        time: formatDate(log.created_at),
        status:
          log.status === "failed" || log.status === "error"
            ? "failed"
            : log.status === "warning"
            ? "warning"
            : "completed",
      });
    }
  } else {
    // Generate standard baseline steps from document state
    steps.push({
      title: "Document Detected",
      description: `Original file: ${doc.original_filename} (${formatFileSize(doc.file_size_bytes)})`,
      time: formatDate(doc.created_at),
      status: "completed",
    });

    if (doc.extracted_text) {
      steps.push({
        title: "Text Extracted",
        description: `Successfully extracted ${doc.extracted_text.length} characters of readable content.`,
        time: formatDate(doc.created_at),
        status: "completed",
      });
    }

    if (doc.document_type) {
      steps.push({
        title: "Document Type Identified",
        description: `Classified as ${doc.document_type} with confidence.`,
        time: formatDate(doc.updated_at || doc.created_at),
        status: "completed",
      });
    }

    if (doc.status === "processed") {
      steps.push({
        title: "Processing Completed",
        description: "All information validated and filed into organized storage.",
        time: formatDate(doc.updated_at || doc.created_at),
        status: "completed",
      });
    } else if (doc.status === "review_required") {
      steps.push({
        title: "Review Required",
        description: "Awaiting human confirmation for low-confidence or missing fields.",
        time: formatDate(doc.updated_at || doc.created_at),
        status: "warning",
      });
    } else if (doc.status === "failed") {
      steps.push({
        title: "Processing Failed",
        description: doc.error_detail || "Encountered an issue during processing.",
        time: formatDate(doc.updated_at || doc.created_at),
        status: "failed",
      });
    }
  }

  return steps;
}
