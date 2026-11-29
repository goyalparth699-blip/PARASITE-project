"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, MessageSquare, Plus, Send, Trash2 } from "lucide-react";
import {
  createChatConversation,
  deleteChatConversation,
  getChatConversation,
  getChatConversations,
  sendChatMessage,
} from "@/lib/api";
import type { ChatConversation, ChatMessage } from "@/types";

export default function AssistantPage() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending, scrollToBottom]);

  const loadConversation = useCallback(async (id: string) => {
    setActiveId(id);
    setLoadingMessages(true);
    setError(null);
    try {
      const data = await getChatConversation(id);
      setMessages(data.messages ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load conversation."
      );
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setLoadingConversations(true);
      setError(null);
      try {
        const list = await getChatConversations();
        if (cancelled) return;
        setConversations(list);
        if (list.length > 0) {
          await loadConversation(list[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load conversations."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingConversations(false);
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [loadConversation]);

  const handleCreateConversation = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createChatConversation("New conversation");
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      setMessages(created.messages ?? []);
      inputRef.current?.focus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create conversation."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    id: string
  ) => {
    e.stopPropagation();
    if (deletingId) return;
    setDeletingId(id);
    setError(null);
    try {
      await deleteChatConversation(id);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeId === id) {
        if (remaining.length > 0) {
          await loadConversation(remaining[0].id);
        } else {
          setActiveId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete conversation."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError(null);
    setInput("");
    setSending(true);

    let targetConversationId = activeId;

    try {
      if (!targetConversationId) {
        const title =
          trimmed.length > 48 ? `${trimmed.slice(0, 48)}...` : trimmed;
        const created = await createChatConversation(title);
        setConversations((prev) => [created, ...prev]);
        targetConversationId = created.id;
        setActiveId(created.id);
      }

      const optimisticUserMessage: ChatMessage = {
        id: `temp-user-${Date.now()}`,
        conversation_id: targetConversationId,
        role: "user",
        content: trimmed,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticUserMessage]);

      const assistantReply = await sendChatMessage(
        targetConversationId,
        trimmed
      );
      setMessages((prev) => [...prev, assistantReply]);

      try {
        const updatedList = await getChatConversations();
        setConversations(updatedList);
      } catch {
        // Non-fatal sidebar refresh failure
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send message."
      );
      setInput(trimmed);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const activeConversation = conversations.find((c) => c.id === activeId);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0d0d0f] text-white/60">
      {/* Left Sidebar: 280px conversation list */}
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0d0d0f]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <MessageSquare className="h-4 w-4 text-indigo-400" />
            <span>Assistant</span>
          </div>
          <button
            type="button"
            onClick={handleCreateConversation}
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loadingConversations ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-12 animate-pulse rounded-lg bg-white/[0.04]"
                />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <MessageSquare className="mb-2 h-8 w-8 text-white/20" />
              <p className="text-xs font-medium text-white/60">
                No conversations yet
              </p>
              <p className="mt-1 text-[11px] text-white/40">
                Start a new chat to query your documents.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeId;
                return (
                  <li key={conv.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => loadConversation(conv.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          loadConversation(conv.id);
                        }
                      }}
                      className={`group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "bg-indigo-600/20 text-white ring-1 ring-indigo-500/40"
                          : "text-white/60 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <MessageSquare
                          className={`h-4 w-4 shrink-0 ${
                            isSelected ? "text-indigo-400" : "text-white/40"
                          }`}
                        />
                        <span className="truncate text-xs font-medium">
                          {conv.title || "Untitled conversation"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteConversation(e, conv.id)}
                        disabled={deletingId === conv.id}
                        aria-label={`Delete ${conv.title || "conversation"}`}
                        className="rounded p-1 text-white/30 opacity-0 transition-all hover:bg-white/[0.08] hover:text-red-400 group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Chat Area */}
      <section className="flex min-w-0 flex-1 flex-col bg-[#0d0d0f]">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-white">
              {activeConversation?.title || "PARASITE Document Assistant"}
            </h1>
            <p className="text-xs text-white/40">
              Ask questions across your indexed documents with RAG citations
            </p>
          </div>
          {activeConversation && (
            <button
              type="button"
              onClick={(e) =>
                handleDeleteConversation(e, activeConversation.id)
              }
              disabled={deletingId === activeConversation.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-xs text-white/60 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          )}
        </header>

        {/* Error banner */}
        {error && (
          <div className="mx-6 mt-4 flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="ml-4 text-red-200 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {loadingMessages ? (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="ml-auto h-14 w-2/3 animate-pulse rounded-2xl bg-indigo-600/20" />
              <div className="mr-auto h-24 w-3/4 animate-pulse rounded-2xl bg-white/[0.05]" />
              <div className="ml-auto h-12 w-1/2 animate-pulse rounded-2xl bg-indigo-600/20" />
            </div>
          ) : messages.length === 0 && !sending ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
                <MessageSquare className="h-6 w-6 text-indigo-400" />
              </div>
              <h2 className="text-base font-semibold text-white">
                Ask your document archive
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-white/60">
                Query invoices, contracts, receipts, and reports. Answers
                include clickable citations linking directly to source documents.
              </p>
              {!activeId && (
                <button
                  type="button"
                  onClick={handleCreateConversation}
                  disabled={creating}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Start new conversation</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col space-y-5">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? "bg-indigo-600 text-white shadow-sm shadow-indigo-950/50"
                          : "border border-white/[0.08] bg-white/[0.04] text-white/90"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>

                      {!isUser &&
                        msg.document_references &&
                        msg.document_references.length > 0 && (
                          <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                            <p className="mb-1.5 text-[11px] font-medium text-white/40">
                              Sources
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.document_references.map((ref, index) => (
                                <Link
                                  key={`${ref.document_id}-${index}`}
                                  href={`/documents/${ref.document_id}`}
                                  title={ref.excerpt || ref.filename}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-300 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/25 hover:text-indigo-200"
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="max-w-[200px] truncate">
                                    {ref.filename || ref.document_id}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>

                    {!isUser && msg.model_used && (
                      <span className="mt-1 px-1 text-[10px] text-white/30">
                        {msg.model_used}
                      </span>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start">
                  <div className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-400" />
                    <span
                      className="h-2 w-2 animate-pulse rounded-full bg-indigo-400"
                      style={{ animationDelay: "150ms" }}
                    />
                    <span
                      className="h-2 w-2 animate-pulse rounded-full bg-indigo-400"
                      style={{ animationDelay: "300ms" }}
                    />
                    <span className="ml-1 text-xs text-white/60">
                      Searching documents...
                    </span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Input Form */}
        <div className="border-t border-white/[0.08] bg-[#0d0d0f] px-6 py-4">
          <form
            onSubmit={handleSendMessage}
            className="mx-auto flex max-w-3xl items-center gap-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your documents..."
              disabled={sending}
              className="flex-1 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm text-white placeholder-white/40 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/40 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
