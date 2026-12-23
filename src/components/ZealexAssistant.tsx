import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useState } from "react";
import { X, Minus, MessageCircle, RotateCcw, ThumbsUp, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputFooter,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { ZealexCoin } from "@/components/site/Logo";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const MAX_INPUT_CHARS = 500;

const STARTERS = [
  "How do I sell a gift card?",
  "Which crypto do you support?",
  "How does KYC work?",
];

const messageText = (message: UIMessage): string =>
  message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");

/**
 * Splits the trailing "Sources: id, id" citation line the model appends, so the
 * answer body is displayed clean and the ids can be rendered as fact chips.
 */
const extractSources = (text: string): { body: string; ids: string[] } => {
  const match = text.match(/\n+Sources?:\s*([\w\- ,]+)\s*$/i);
  if (!match || match.index === undefined) return { body: text, ids: [] };
  const ids = match[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return { body: text.slice(0, match.index).trimEnd(), ids };
};

const prettyFactId = (id: string): string =>
  id
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

type FactMap = Record<string, string>;

type Feedback = "helpful" | "not_helpful";

export function ZealexAssistant() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [factLabels, setFactLabels] = useState<FactMap>({});
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/chat" }), []);
  const { messages, sendMessage, status, error, stop, regenerate } = useChat({
    transport,
  });

  useEffect(() => {
    const openAssistant = () => {
      setOpen(true);
      setMinimized(false);
    };
    window.addEventListener("zealex:open-assistant", openAssistant);
    return () => window.removeEventListener("zealex:open-assistant", openAssistant);
  }, []);

  // Fact labels come from the admin-managed settings (public read). Best-effort.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "assistant_facts")
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data?.value) return;
        const map: FactMap = {};
        if (Array.isArray(data.value)) {
          for (const f of data.value as { id?: string; label?: string }[]) {
            if (f.id && f.label) map[f.id] = f.label;
          }
        }
        setFactLabels(map);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const busy = status === "submitted" || status === "streaming";
  const lastMessage = messages[messages.length - 1];
  const lastIsEmpty = lastMessage?.role === "assistant" && messageText(lastMessage).length === 0;

  const handleSubmit = (message: { text?: string }) => {
    const text = (message.text ?? "").trim().slice(0, MAX_INPUT_CHARS);
    if (!text || busy) return;
    sendMessage({ text });
  };

  return (
    <div className="pointer-events-none fixed right-4 bottom-24 z-[80] md:right-5 md:bottom-5">
      {/* Launcher */}
      <button
        type="button"
        aria-label={open && minimized ? "Restore Zealex Assistant" : "Ask Zealex AI"}
        aria-expanded={open && !minimized}
        onClick={() => {
          if (open && minimized) {
            setMinimized(false);
            return;
          }
          if (open) {
            setOpen(false);
            setMinimized(false);
            return;
          }
          setOpen(true);
        }}
        className={cn(
          "pointer-events-auto group relative flex size-14 cursor-pointer items-center justify-center rounded-full",
          "bg-gradient-gold text-gold-foreground shadow-gold transition-transform duration-200",
          "hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          open && !minimized && "pointer-events-none opacity-0",
        )}
      >
        <MessageCircle className="size-6" />
        <span className="pointer-events-none absolute right-full mr-3 hidden items-center rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background opacity-0 shadow transition-opacity group-hover:opacity-100 md:flex">
          {open && minimized ? "Restore Zealex Assistant" : "Ask Zealex AI"}
        </span>
      </button>

      {/* Chat panel */}
      {open && !minimized && (
        <div
          role="dialog"
          aria-label="Zealex Assistant"
          className={cn(
            "pointer-events-auto fixed inset-0 flex flex-col overflow-hidden border border-border bg-background shadow-gold",
            "md:inset-auto md:bottom-5 md:right-5 md:h-[520px] md:w-[380px] md:rounded-2xl",
          )}
        >
          {/* Header */}
          <div className="flex items-center gap-2.5 bg-gradient-gold px-4 py-3 text-gold-foreground">
            <ZealexCoin className="size-7 shrink-0" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-semibold">Zealex Assistant</p>
              <p className="truncate text-xs opacity-80">Answers about Zealex services</p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Minimize chat"
              className="text-gold-foreground hover:bg-black/10 hover:text-gold-foreground"
              onClick={() => setMinimized(true)}
            >
              <Minus className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close chat"
              className="text-gold-foreground hover:bg-black/10 hover:text-gold-foreground"
              onClick={() => {
                setOpen(false);
                setMinimized(false);
              }}
            >
              <X className="size-4" />
            </Button>
          </div>

          {/* Transcript */}
          <Conversation className="min-h-0 flex-1 bg-background">
            <ConversationContent className="gap-4 p-4">
              {messages.length === 0 && !error ? (
                <ConversationEmptyState
                  className="justify-start"
                  title="Hi, I'm the Zealex Assistant"
                  description="Ask me about selling gift cards or crypto, KYC, deposits, withdrawals, referrals, rates, or troubleshooting."
                  icon={<ZealexCoin className="size-10" />}
                >
                  <div className="mt-2 flex flex-col gap-2">
                    {STARTERS.map((starter) => (
                      <Button
                        key={starter}
                        variant="goldOutline"
                        size="sm"
                        className="justify-start rounded-full"
                        onClick={() => sendMessage({ text: starter })}
                      >
                        {starter}
                      </Button>
                    ))}
                  </div>
                </ConversationEmptyState>
              ) : (
                <>
                  {messages.map((message, index) => {
                    const { body, ids } = extractSources(messageText(message));
                    if (!body) return null;
                    const isLast = index === messages.length - 1;
                    const messageFeedback = feedback[message.id];
                    return (
                      <Message key={message.id} from={message.role}>
                        <MessageContent
                          className={cn(
                            "min-w-0 max-w-full overflow-visible break-words rounded-2xl px-4 py-3 text-sm leading-relaxed",
                            message.role === "user" &&
                              "group-[.is-user]:bg-gold group-[.is-user]:text-gold-foreground",
                          )}
                        >
                          <MessageResponse>{body}</MessageResponse>
                          {message.role === "assistant" && ids.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-medium text-muted-foreground">
                                Based on:
                              </span>
                              {ids.map((id) => (
                                <span
                                  key={id}
                                  className="rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[11px] font-medium text-foreground"
                                >
                                  {factLabels[id] ?? prettyFactId(id)}
                                </span>
                              ))}
                            </div>
                          )}
                        </MessageContent>
                        {message.role === "assistant" && !(isLast && busy) && (
                          <div className="mt-1 flex w-full max-w-[95%] items-center gap-1 px-1">
                            {messageFeedback ? (
                              <span className="text-[11px] text-muted-foreground">
                                Thanks for your feedback.
                              </span>
                            ) : (
                              <>
                                <span className="text-[11px] text-muted-foreground">
                                  Was this helpful?
                                </span>
                                <button
                                  type="button"
                                  aria-label="Helpful answer"
                                  onClick={() =>
                                    setFeedback((s) => ({ ...s, [message.id]: "helpful" }))
                                  }
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                  <ThumbsUp className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Not helpful"
                                  onClick={() =>
                                    setFeedback((s) => ({ ...s, [message.id]: "not_helpful" }))
                                  }
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                  <ThumbsDown className="size-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </Message>
                    );
                  })}
                  {error ? (
                    <div className="flex w-full max-w-[95%] flex-col gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                      <p>Something went wrong on our end. Please try again in a moment.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-fit"
                        onClick={() => regenerate()}
                      >
                        <RotateCcw className="size-4" />
                        Try again
                      </Button>
                    </div>
                  ) : status === "submitted" || lastIsEmpty ? (
                    <Message from="assistant">
                      <MessageContent>
                        <Shimmer className="text-sm" duration={1.4}>
                          Thinking…
                        </Shimmer>
                      </MessageContent>
                    </Message>
                  ) : null}
                </>
              )}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>

          {/* Composer */}
          <div className="border-t border-border bg-background p-3">
            <PromptInput
              onSubmit={handleSubmit}
              className="rounded-xl border-input bg-background shadow-sm"
            >
              <PromptInputTextarea
                placeholder="Ask about Zealex…"
                maxLength={MAX_INPUT_CHARS}
                rows={1}
                className="max-h-28 min-h-10"
              />
              <PromptInputFooter className="justify-end">
                <PromptInputSubmit status={status} onStop={stop} variant="gold" disabled={false} />
              </PromptInputFooter>
            </PromptInput>
            <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
              For account-specific issues, contact support.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
