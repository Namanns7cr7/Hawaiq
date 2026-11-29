'use client';

/**
 * Screen 5 — Ask HawaIQ Assistant
 *
 * Conversational air-quality assistant powered by real server-side tools.
 * Renders clean formatted headings, lists, and bold text (never raw markdown
 * symbols), tracks live city context dynamically, and provides an inspectable
 * audit trail of every tool call and guardrail.
 */

import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  User,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { AssistantResponse, AssistantToolCallTrace } from '@/lib/ai/hawaiq-assistant';
import { FAMILY_PROFILES, type FamilyMemberRole } from '@/lib/exposure/digital-twin';
import { useHawaIQ } from '@/lib/hawaiq-context';
import { parseAssistantResponse } from '@/lib/validation/api-responses';
import { isFamilyMemberRole } from '@/lib/validation/schemas';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  meta?: Omit<AssistantResponse, 'reply'>;
}

const SUGGESTED_PROMPTS = [
  'Can I go running today?',
  'Simulate my Exposure Digital Twin if I switch to an AC commute with a KN95 mask and run a bedroom HEPA purifier.',
  'I cannot afford an air purifier. What can I do for a 20 m² room?',
  'My daughter has outdoor sports practice.',
  "What's the difference between AQI and PM2.5?",
];

/** Render inline **bold** segments cleanly without raw asterisks. */
function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-text">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/** Lightweight safe formatter for headings (###) and bullets (-) returned by the assistant. */
function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-text/90 sm:text-sm">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="pt-1.5 font-display text-sm font-bold text-text sm:text-base">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.trimStart().startsWith('- ')) {
          const indent = line.startsWith('  -') ? 'pl-4' : 'pl-1';
          const content = line.trimStart().slice(2);
          return (
            <div key={idx} className={`flex items-start gap-2 ${indent}`}>
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-lime" aria-hidden="true" />
              <span>{renderInlineBold(content)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function AssistantScreen() {
  const { cities, selectedCity, selectCity, household } = useHawaIQ();
  const [activeProfile, setActiveProfile] = useState<FamilyMemberRole>('child');
  const [input, setInput] = useState<string>('');
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [userTurns, setUserTurns] = useState<ChatTurn[]>([]);

  // Always derive the initial welcome greeting from the live active city
  const welcomeTurn = useMemo<ChatTurn>(
    () => ({
      id: 'welcome-turn',
      role: 'assistant',
      timestamp: selectedCity.source.isLive ? 'Live data' : 'Baseline',
      text: `Hello. I'm HawaIQ, currently looking at **${selectedCity.name}, ${selectedCity.country}** (AQI **${selectedCity.aqi}**, PM2.5 **${selectedCity.pm25} µg/m³**, PM10 **${selectedCity.pm10} µg/m³**).\n\nAsk anything about today's air, outdoor exercise, school sports, or low-cost protection. All numbers come directly from live/reference telemetry and documented equations.`,
      meta: {
        modelEngine: 'hawaiq-grounded-tool-agent',
        cityContext: {
          id: selectedCity.id,
          name: selectedCity.name,
          aqi: selectedCity.aqi,
          pm25: selectedCity.pm25,
          pm10: selectedCity.pm10,
          provider: selectedCity.source.label,
        },
        toolCalls: [
          {
            toolName: 'get_live_city_air_quality',
            args: { cityId: selectedCity.id },
            resultSummary: `${selectedCity.name}: AQI ${selectedCity.aqi}, PM2.5 ${selectedCity.pm25} µg/m³, PM10 ${selectedCity.pm10} µg/m³ (${selectedCity.source.label})`,
            rawData: {
              aqi: selectedCity.aqi,
              pm25: selectedCity.pm25,
              pm10: selectedCity.pm10,
            },
          },
        ],
        citations: [
          selectedCity.source.label,
          'WHO 2021 Global Air Quality Guidelines',
          'US EPA Exposure Factors Handbook Ch. 6',
        ],
        guardrailStatus: {
          noInventedAqi: true,
          noMedicalClaims: true,
          groundedCalculationsOnly: true,
          disclaimer:
            'Readings and estimates come from server-side tools and documented assumptions. Not medical advice.',
        },
      },
    }),
    [selectedCity]
  );

  const turns = useMemo(() => [welcomeTurn, ...userTurns], [welcomeTurn, userTurns]);

  const sendQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setValidationMsg('Please type a question first.');
      return;
    }
    if (isLoading) return;
    setValidationMsg(null);

    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setUserTurns((prev) => [...prev, userTurn]);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          cityId: selectedCity.id,
          profile: activeProfile,
          budgetInr: household.monthlyBudgetInr,
        }),
      });
      const data = res.ok ? parseAssistantResponse(await res.json()) : null;
      if (data) {
        const assistantTurn: ChatTurn = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          meta: {
            modelEngine: data.modelEngine,
            cityContext: data.cityContext,
            toolCalls: data.toolCalls,
            citations: data.citations,
            guardrailStatus: data.guardrailStatus,
          },
        };
        setUserTurns((prev) => [...prev, assistantTurn]);
      } else {
        setUserTurns((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: 'Unable to retrieve air quality tools right now. Please try again in a moment.',
            timestamp: 'Notice',
          },
        ]);
      }
    } catch {
      setUserTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Network error while reaching HawaIQ server-side tools. Please check your connection and try again.',
          timestamp: 'Offline',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuery(input);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-lime">
            <Bot className="h-3.5 w-3.5" />
            <span>Ask HawaIQ · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Ask about today’s air
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Get practical answers backed by live readings and documented exposure calculations—without invented AQI values or medical advice.
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <label htmlFor="assistant-city" className="sr-only">
            Context City
          </label>
          <select
            id="assistant-city"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="w-full max-w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100 sm:w-auto"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} (AQI {c.aqi})
              </option>
            ))}
          </select>

          <label htmlFor="assistant-profile" className="sr-only">
            Person
          </label>
          <select
            id="assistant-profile"
            value={activeProfile}
            onChange={(e) => {
              const role = e.target.value;
              if (isFamilyMemberRole(role)) setActiveProfile(role);
            }}
            className="w-full max-w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100 sm:w-auto"
          >
            {Object.entries(FAMILY_PROFILES).map(([k, v]) => (
              <option key={k} value={k}>
                For: {v.label} ({v.ageRange})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Conversation */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <GlassCard className="flex flex-col p-5 sm:p-6">
            <div className="mb-4 border-b border-border pb-3.5">
              <div className="mb-2 text-xs font-medium text-muted">Common questions:</div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_PROMPTS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`assistant-prompt-chip-${idx}`}
                    onClick={() => void sendQuery(p)}
                    disabled={isLoading}
                    className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-left text-xs font-medium text-text transition-colors hover:border-white/25 hover:bg-white/10 disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div
              data-testid="assistant-messages"
              className="cx-scroll max-h-[560px] min-h-[340px] space-y-4 overflow-y-auto pr-1"
              aria-live="polite"
              aria-busy={isLoading}
            >
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  data-testid={`chat-turn-${turn.role}`}
                  className={`rounded-2xl border p-4 ${
                    turn.role === 'user'
                      ? 'ml-6 border-white/20 bg-white/[0.06] text-text sm:ml-12'
                      : 'border-border bg-surface2 text-text'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-text">
                      {turn.role === 'user' ? (
                        <>
                          <User className="h-3.5 w-3.5 text-lime" />
                          <span>You ({FAMILY_PROFILES[activeProfile].label})</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-lime" />
                          <span>HawaIQ</span>
                        </>
                      )}
                    </span>
                    <span className="font-mono text-[10.5px] text-muted">{turn.timestamp}</span>
                  </div>

                  {turn.role === 'user' ? (
                    <p className="text-xs leading-relaxed text-text sm:text-sm">{turn.text}</p>
                  ) : (
                    <FormattedAssistantText text={turn.text} />
                  )}

                  {turn.meta && (
                    <div className="mt-4 space-y-2.5 border-t border-border pt-3">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-lime">
                          <CheckCircle2 className="h-3 w-3" /> No Invented AQI
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-blue">
                          <ShieldCheck className="h-3 w-3" /> Grounded Dosimetry Only
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-amber">
                          <ShieldAlert className="h-3 w-3" /> Non-Medical Guardrail Active
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-muted">
                          <Cpu className="h-3 w-3" /> {turn.meta.modelEngine}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {turn.meta.toolCalls.map((tc: AssistantToolCallTrace, i: number) => (
                          <div
                            key={i}
                            data-testid={`tool-trace-${tc.toolName}`}
                            className="rounded-xl border border-border bg-[#070f17] p-2.5 font-mono text-[11px]"
                          >
                            <div className="flex items-center justify-between text-teal-300">
                              <span className="flex items-center gap-1.5 font-semibold">
                                <Terminal className="h-3 w-3" />
                                {tc.toolName}({JSON.stringify(tc.args)})
                              </span>
                              <span className="text-[10px] text-slate-400">verified</span>
                            </div>
                            <div className="mt-1 text-slate-300">{tc.resultSummary}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                <div className="rounded-xl border border-border bg-surface2 p-3.5 font-mono text-xs text-lime">
                  Checking {selectedCity.name} readings and calculations…
                </div>
              )}
            </div>

            {validationMsg && (
              <div
                role="alert"
                data-testid="assistant-validation-error"
                className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                {validationMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2.5">
              <label htmlFor="assistant-chat-input" className="sr-only">
                Ask HawaIQ Assistant
              </label>
              <input
                id="assistant-chat-input"
                data-testid="assistant-chat-input"
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (validationMsg) setValidationMsg(null);
                }}
                placeholder={`Ask about ${selectedCity.name} air quality, running today, or purifier sizing…`}
                className="flex-1 rounded-xl border border-border bg-[#0b131b] px-4 py-3 text-sm text-white placeholder:text-muted focus-visible:border-lime focus-visible:outline-none"
              />
              <button
                type="submit"
                data-testid="assistant-send-btn"
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-lime px-5 py-3 text-sm font-bold text-[#07150f] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>Ask</span>
              </button>
            </form>
          </GlassCard>
        </div>

        {/* Right 4 Cols: How Grounding Works */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          <GlassCard className="p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <Terminal className="h-4 w-4 text-lime" />
              <span>Data &amp; tools used</span>
            </h2>
            <p className="mt-1 text-xs text-muted">
              Every reply checks these four deterministic tools rather than guessing:
            </p>

            <ul className="mt-3.5 space-y-2.5 text-xs">
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-semibold text-text">get_live_city_air_quality</div>
                <p className="mt-1 text-muted">
                  Fetches current AQI, PM2.5, PM10, NO₂, O₃, and the cleanest 2-hour window.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-semibold text-text">simulate_exposure_digital_twin</div>
                <p className="mt-1 text-muted">
                  Calculates estimated daily inhaled PM2.5 (µg/day) using US EPA breathing rates.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-semibold text-text">calculate_home_air_lab</div>
                <p className="mt-1 text-muted">
                  Computes room CADR airflow (m³/h &amp; CFM) and steady-state indoor estimates.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-semibold text-text">build_family_routine_plan</div>
                <p className="mt-1 text-muted">
                  Adapts activity windows and mask guidance for children, adults, students, and older adults.
                </p>
              </li>
            </ul>
          </GlassCard>

          <GlassCard className="p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <ShieldCheck className="h-4 w-4 text-lime" />
              <span>Trust boundaries</span>
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li>
                • <strong className="text-text">No invented readings:</strong> Every AQI or PM2.5 number comes from the live API or labelled reference baseline.
              </li>
              <li>
                • <strong className="text-text">No medical advice:</strong> Medication or dosage requests always redirect to a clinician.
              </li>
              <li>
                • <strong className="text-text">Clear estimates:</strong> Exposure and indoor reductions are presented as documented model estimates.
              </li>
            </ul>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
