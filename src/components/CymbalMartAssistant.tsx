import {
  ArrowUpRight,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AssistantMessage,
  AssistantNavAction,
  getInitialAssistantMessage,
  respondWithCymbalMartAssistant,
} from '../agent/assistantBot';
import { formatCurrency, getCatalogItem } from '../data/catalog';
import { useVoiceControl } from '../hooks/useVoiceControl';
import {
  ActiveTab,
  CartItem,
  PartyBrief,
  PlannedLineItem,
  PlannerStep,
} from '../types';

interface CymbalMartAssistantProps {
  brief: PartyBrief;
  planItems: PlannedLineItem[];
  cart: CartItem[];
  onApplyPlanUpdate: (brief: PartyBrief, items: PlannedLineItem[], note?: string) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onNavigateStep: (step: PlannerStep) => void;
  onOpenBag: () => void;
  onInspectItem: (itemId: string) => void;
}

const STORAGE_KEY_CHAT = 'cymbalmart_assistant_chat_v1';
const STORAGE_KEY_AUTOSPEAK = 'cymbalmart_voice_autospeak_v1';

const QUICK_PROMPTS = [
  'Check my budget',
  'Optimize cost',
  'Delivery info',
  'Zero-proof drinks',
  'Help',
];

export function CymbalMartAssistant({
  brief,
  planItems,
  cart,
  onApplyPlanUpdate,
  onNavigateTab,
  onNavigateStep,
  onOpenBag,
  onInspectItem,
}: CymbalMartAssistantProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_AUTOSPEAK) === 'true';
    } catch {
      return false;
    }
  });
  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CHAT);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [getInitialAssistantMessage({ brief, planItems, cart })];
  });

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sendMessageRef = useRef<(text: string, source?: 'text' | 'voice') => void>(() => {});

  const voice = useVoiceControl({
    onFinalTranscript: (transcript) => {
      sendMessageRef.current(transcript, 'voice');
    },
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AUTOSPEAK, String(autoSpeak));
    } catch {
      // ignore storage errors
    }
  }, [autoSpeak]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    } else {
      voice.stopListening();
      voice.stopSpeaking();
    }
  }, [open, messages]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const executeNavTarget = (
    target: Exclude<AssistantNavAction['target'], { kind: 'prompt' }>,
    closePanel: boolean
  ) => {
    if (target.kind === 'tab') {
      onNavigateTab(target.tab);
      if (closePanel) setOpen(false);
    } else if (target.kind === 'step') {
      onNavigateTab('planner');
      onNavigateStep(target.step);
      if (closePanel) setOpen(false);
    } else if (target.kind === 'bag') {
      onOpenBag();
      if (closePanel) setOpen(false);
    }
  };

  const sendMessage = (text: string, source: 'text' | 'voice' = 'text') => {
    const clean = text.trim();
    if (!clean) return;

    const userMessage: AssistantMessage = {
      id: `cm-user-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      }),
    };

    const result = respondWithCymbalMartAssistant(clean, {
      brief,
      planItems,
      cart,
    });

    if (result.updatedBrief && result.updatedPlanItems) {
      onApplyPlanUpdate(result.updatedBrief, result.updatedPlanItems, result.agentNote);
    }

    if (result.autoNavigate) {
      executeNavTarget(result.autoNavigate, false);
    }

    setMessages((prev) => [...prev.slice(-28), userMessage, result.reply]);
    setDraft('');

    // Speak reply aloud when read-aloud is enabled or the user spoke their command.
    if (voice.synthesisSupported && (autoSpeak || source === 'voice')) {
      voice.speak(result.reply.text, result.reply.id);
    }
  };

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(draft, 'text');
  };

  const handleAction = (action: AssistantNavAction) => {
    if (action.target.kind === 'prompt') {
      sendMessage(action.target.text, 'text');
    } else {
      executeNavTarget(action.target, true);
    }
  };

  const handleResetChat = () => {
    voice.stopListening();
    voice.stopSpeaking();
    setMessages([getInitialAssistantMessage({ brief, planItems, cart })]);
  };

  const handleToggleAutoSpeak = () => {
    setAutoSpeak((prev) => {
      const next = !prev;
      if (!next) voice.stopSpeaking();
      return next;
    });
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print flex flex-col items-end">
      {/* Chat Panel */}
      {open && (
        <section
          aria-label="CymbalMart Assistant"
          className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[400px] h-[540px] max-h-[76vh] bg-surface border border-line rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-forest text-white flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-base font-medium leading-tight">
                CymbalMart Assistant
              </h2>
              <p className="text-[11px] text-white/80 mt-0.5 truncate">
                {voice.recognitionSupported || voice.synthesisSupported
                  ? 'Local rules & browser voice · No API key'
                  : 'Local rules · Manual text mode'}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {voice.synthesisSupported && (
                <button
                  type="button"
                  onClick={handleToggleAutoSpeak}
                  aria-pressed={autoSpeak}
                  className={`w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    autoSpeak
                      ? 'bg-white/20 text-white'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                  aria-label={autoSpeak ? 'Mute automatic voice replies' : 'Read replies aloud automatically'}
                  title={autoSpeak ? 'Auto-read replies: On' : 'Auto-read replies: Off'}
                >
                  {autoSpeak ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleResetChat}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Reset conversation"
                title="Reset conversation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close CymbalMart Assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Message Feed */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-canvas/60"
          >
            {messages.map((msg) => {
              const isThisSpeaking = voice.isSpeaking && voice.speakingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'pl-8 flex flex-col items-end'
                      : 'pr-4 flex flex-col items-start'
                  }
                >
                  <div
                    className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-forest text-white'
                        : 'bg-surface border border-line text-ink'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.highlights && msg.highlights.length > 0 && (
                      <ul className="mt-2 pt-2 border-t border-line space-y-1 text-xs text-ink-muted">
                        {msg.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}

                    {msg.matchedItemIds && msg.matchedItemIds.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-line space-y-1.5">
                        {msg.matchedItemIds.map((id) => {
                          const item = getCatalogItem(id);
                          if (!item) return null;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                onInspectItem(id);
                                setOpen(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-md bg-canvas hover:bg-mist border border-line text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                            >
                              <span className="font-medium text-ink truncate">{item.name}</span>
                              <span className="inline-flex items-center gap-1 text-forest tabular-nums shrink-0">
                                {formatCurrency(item.price)}
                                <ArrowUpRight className="w-3 h-3" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {msg.role === 'assistant' && msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.actions.map((act) => (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => handleAction(act)}
                          className="px-2.5 py-1 text-xs font-medium text-ink-muted bg-surface border border-line hover:border-forest/45 hover:text-ink rounded-md transition-colors cursor-pointer"
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-1 flex items-center gap-2 text-[10px] text-ink-subtle tabular-nums">
                    <span>
                      {msg.role === 'user' ? 'You' : 'Assistant'} · {msg.timestamp}
                    </span>
                    {msg.role === 'assistant' && voice.synthesisSupported && (
                      <button
                        type="button"
                        onClick={() => voice.speak(msg.text, msg.id)}
                        className={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                          isThisSpeaking ? 'text-forest' : 'hover:text-ink'
                        }`}
                        aria-label={isThisSpeaking ? 'Stop reading reply' : 'Read reply aloud'}
                      >
                        {isThisSpeaking ? (
                          <>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Voice Status / Error Feedback Strip */}
          {(voice.isListening || voice.isSpeaking || voice.voiceError) && (
            <div
              role="status"
              aria-live="polite"
              className={`px-3.5 py-2 border-t border-line flex items-center justify-between gap-2 text-xs shrink-0 ${
                voice.voiceError
                  ? 'bg-red-50 text-red-800'
                  : 'bg-forest-tint text-ink'
              }`}
            >
              <span className="truncate">
                {voice.isListening
                  ? voice.interimTranscript
                    ? `Listening: “${voice.interimTranscript}”`
                    : 'Listening — speak a command or question'
                  : voice.isSpeaking
                    ? 'Reading reply aloud…'
                    : voice.voiceError}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (voice.isListening) voice.stopListening();
                  else if (voice.isSpeaking) voice.stopSpeaking();
                  else voice.clearError();
                }}
                className="font-medium underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {voice.isListening || voice.isSpeaking ? 'Stop' : 'Dismiss'}
              </button>
            </div>
          )}

          {/* Quick Prompt Bar + Manual Text / Voice Composer */}
          <div className="p-3 bg-surface border-t border-line space-y-2.5 shrink-0">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q, 'text')}
                  className="px-2.5 py-1 text-[11px] font-medium text-ink-muted bg-mist hover:bg-mist-strong hover:text-ink rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex gap-2">
              <button
                type="button"
                onClick={voice.toggleListening}
                aria-pressed={voice.isListening}
                aria-label={
                  !voice.recognitionSupported
                    ? 'Voice input unavailable — type manually'
                    : voice.isListening
                      ? 'Stop voice input'
                      : 'Start voice input'
                }
                title={
                  !voice.recognitionSupported
                    ? 'Voice input unavailable in this browser — type manually'
                    : voice.isListening
                      ? 'Stop listening'
                      : 'Speak your command'
                }
                className={`w-10 h-10 rounded-md inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 ${
                  voice.isListening
                    ? 'bg-red-700 hover:bg-red-800 text-white'
                    : voice.recognitionSupported
                      ? 'bg-mist hover:bg-mist-strong text-ink border border-line'
                      : 'bg-canvas text-ink-subtle border border-line'
                }`}
              >
                {voice.isListening ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : voice.recognitionSupported ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4" />
                )}
              </button>

              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  voice.isListening
                    ? 'Listening… or type manually'
                    : 'Type or speak a request...'
                }
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-canvas border border-line rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />

              <button
                type="submit"
                disabled={!draft.trim()}
                className="w-10 h-10 bg-forest hover:bg-forest-hover disabled:opacity-45 text-white rounded-md transition-colors shrink-0 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-4 py-3 bg-forest hover:bg-forest-hover text-white text-sm font-medium rounded-full shadow-lg transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        aria-expanded={open}
        aria-label={open ? 'Close CymbalMart Assistant' : 'Open CymbalMart Assistant'}
      >
        {open ? (
          <>
            <X className="w-4 h-4 shrink-0" />
            <span>Close</span>
          </>
        ) : (
          <>
            <MessageSquare className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>CymbalMart Assistant</span>
          </>
        )}
      </button>
    </div>
  );
}
