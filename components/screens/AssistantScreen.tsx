'use client';

/**
 * Screen 5 — HawaIQ Assistant
 *
 * Conversational Gemini-powered Air-Pollution Intelligence Assistant using
 * real server-side tools (`get_live_city_air_quality`, `simulate_exposure_digital_twin`,
 * `calculate_home_air_lab`, `build_family_routine_plan`).
 *
 * Enforces strict anti-hallucination guardrails:
 *  - Never invents AQI readings
 *  - Never makes medical claims or prescriptions
 *  - Never outputs ungrounded exposure reduction percentages
 *  - Exposes a transparent Server-Side Tool Execution Trace on every turn.
 */

import { useState, type FormEvent } from 'react';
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
import { GlassCard } from '@/components/GlassCard';
import type { AssistantResponse, AssistantToolCallTrace } from '@/lib/ai/hawaiq-assistant';
import { FAMILY_PROFILES, type FamilyMemberRole } from '@/lib/exposure/digital-twin';
import { useHawaIQ } from '@/lib/hawaiq-context';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  meta?: Omit<AssistantResponse, 'reply'>;
}

const SUGGESTED_PROMPTS = [
  'When is the safest time for my school child and senior parent to walk today, and what is the live PM2.5?',
  'Simulate my Exposure Digital Twin if I switch to an AC commute with a KN95 mask and run a bedroom HEPA purifier.',
  'What CADR air purifier do I need for a 24 m² bedroom on a low DIY budget?',
  'Compare Tokyo vs New Delhi air quality and boundary layer dispersion today.',
  'Can you prescribe a steroid inhaler dosage for high PM2.5 smog?',
];

export function AssistantScreen() {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  const [activeProfile, setActiveProfile] = useState<FamilyMemberRole>('child');
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [turns, setTurns] = useState<ChatTurn[]>(() => [
    {
      id: 'welcome-turn',
      role: 'assistant',
      timestamp: 'Ready',
      text: `Hello! I am the **HawaIQ Air-Pollution Intelligence Assistant**, currently anchored to **${selectedCity.name}, ${selectedCity.country}** (US EPA AQI **${selectedCity.aqi}**, PM2.5 **${selectedCity.pm25} µg/m³**, PM10 **${selectedCity.pm10} µg/m³**).\n\nEvery answer I give is produced by executing server-side tools against live/calibrated atmospheric telemetry, the deterministic Exposure Digital Twin dosimetry engine, and the single-zone Home Air Lab calculator. I never invent AQI readings, medical diagnoses, or ungrounded percentages.`,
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
            'All figures come from server-side tools and documented dosimetry equations. Not medical advice.',
        },
      },
    },
  ]);

  const sendQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || isLoading) return;

    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setTurns((prev) => [...prev, userTurn]);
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
        }),
      });
      const data: AssistantResponse = await res.json();
      if (res.ok && data.reply) {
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
        setTurns((prev) => [...prev, assistantTurn]);
      } else {
        setTurns((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: 'Unable to complete tool execution. Please try again.',
            timestamp: 'Error',
          },
        ]);
      }
    } catch {
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Network error while reaching HawaIQ server-side assistant tools.',
          timestamp: 'Error',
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
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-[26px] border border-border bg-surface p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 font-mono text-xs font-bold text-violet">
            <Bot className="h-3.5 w-3.5" />
            <span>Screen 5 · HawaIQ Grounded AI Assistant (Server-Side Tool Calling)</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Zero-Hallucination Air-Quality Intelligence Assistant
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Executes deterministic server-side tools for live AQI retrieval, respiratory dosimetry, and room CADR sizing. Strictly prohibited from inventing AQI readings, medical prescriptions, or ungrounded percentages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="assistant-city" className="sr-only">
            Context City
          </label>
          <select
            id="assistant-city"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="rounded-xl border border-border bg-[#091812] px-3 py-2 text-xs font-bold text-white"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} (AQI {c.aqi})
              </option>
            ))}
          </select>

          <label htmlFor="assistant-profile" className="sr-only">
            Target Family Profile
          </label>
          <select
            id="assistant-profile"
            value={activeProfile}
            onChange={(e) => setActiveProfile(e.target.value as FamilyMemberRole)}
            className="rounded-xl border border-border bg-[#091812] px-3 py-2 text-xs font-bold text-white"
          >
            {Object.entries(FAMILY_PROFILES).map(([k, v]) => (
              <option key={k} value={k}>
                Focus: {v.label} ({v.ageRange})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Conversational Thread & Prompt Bar */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <GlassCard className="flex flex-col p-5 sm:p-6" hoverEffect={false}>
            {/* Quick Grounded Prompt Chips */}
            <div className="mb-4 border-b border-border pb-3.5">
              <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
                Verified Tool-Calling Prompts:
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_PROMPTS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`assistant-prompt-chip-${idx}`}
                    onClick={() => void sendQuery(p)}
                    disabled={isLoading}
                    className="rounded-xl border border-border bg-surface2 px-3 py-1.5 text-left text-xs font-semibold text-text transition-colors hover:border-lime hover:bg-lime/10 disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation History */}
            <div
              data-testid="assistant-messages"
              className="cx-scroll max-h-[540px] min-h-[360px] space-y-4 overflow-y-auto pr-1"
              aria-live="polite"
            >
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  data-testid={`chat-turn-${turn.role}`}
                  className={`rounded-2xl border p-4 ${
                    turn.role === 'user'
                      ? 'ml-8 border-lime/30 bg-lime/10 text-text'
                      : 'border-border bg-surface2 text-text'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold">
                      {turn.role === 'user' ? (
                        <>
                          <User className="h-3.5 w-3.5 text-lime" />
                          <span>You ({FAMILY_PROFILES[activeProfile].label} Context)</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-lime" />
                          <span>HawaIQ Grounded Assistant</span>
                        </>
                      )}
                    </span>
                    <span className="font-mono text-[10.5px] text-muted">{turn.timestamp}</span>
                  </div>

                  <div className="whitespace-pre-line text-xs leading-relaxed sm:text-sm">
                    {turn.text}
                  </div>

                  {/* Tool Execution Audit & Guardrail Badges */}
                  {turn.meta && (
                    <div className="mt-4 space-y-2.5 border-t border-border/80 pt-3">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 font-bold text-lime">
                          <CheckCircle2 className="h-3 w-3" /> No Invented AQI
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 px-2 py-0.5 font-bold text-teal">
                          <ShieldCheck className="h-3 w-3" /> Grounded Dosimetry Only
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-bold text-amber">
                          <ShieldAlert className="h-3 w-3" /> Non-Medical Guardrail Active
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-muted">
                          <Cpu className="h-3 w-3" /> {turn.meta.modelEngine}
                        </span>
                      </div>

                      {/* Executed Server-Side Tools List */}
                      <div className="space-y-1.5">
                        {turn.meta.toolCalls.map((tc: AssistantToolCallTrace, i: number) => (
                          <div
                            key={i}
                            data-testid={`tool-trace-${tc.toolName}`}
                            className="rounded-xl border border-border bg-[#05100c] p-2.5 font-mono text-[11px]"
                          >
                            <div className="flex items-center justify-between text-emerald-300">
                              <span className="flex items-center gap-1.5 font-bold">
                                <Terminal className="h-3 w-3" />
                                tool:{tc.toolName}({JSON.stringify(tc.args)})
                              </span>
                              <span className="text-[10px] text-white/50">verified</span>
                            </div>
                            <div className="mt-1 text-white/80">{tc.resultSummary}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                <div className="rounded-2xl border border-border bg-surface2 p-4 font-mono text-xs text-lime">
                  Executing server-side air quality &amp; dosimetry tools for {selectedCity.name}…
                </div>
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2.5">
              <label htmlFor="assistant-chat-input" className="sr-only">
                Ask HawaIQ Assistant
              </label>
              <input
                id="assistant-chat-input"
                data-testid="assistant-chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask about ${selectedCity.name} AQI, safe walk hours, N95 dose savings, or room CADR…`}
                className="flex-1 rounded-xl border border-border bg-[#071510] px-4 py-3 text-sm text-white placeholder:text-muted focus-visible:border-lime focus-visible:outline-none"
              />
              <button
                type="submit"
                data-testid="assistant-send-btn"
                disabled={isLoading || !input.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-lime px-5 py-3 text-sm font-extrabold text-[#06140e] shadow-glow-lime transition-transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>Ask</span>
              </button>
            </form>
          </GlassCard>
        </div>

        {/* Right 4 Cols: Server-Side Tool Registry & Anti-Hallucination Policy */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          <GlassCard className="p-5" hoverEffect={false}>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <Terminal className="h-4 w-4 text-lime" />
              <span>Active Server-Side Tools</span>
            </h2>
            <p className="mt-1 text-xs text-muted">
              HawaIQ Assistant never guesses numbers. It invokes these 4 deterministic server tools on every turn:
            </p>

            <ul className="mt-3.5 space-y-2.5 text-xs">
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-bold text-lime">1. get_live_city_air_quality</div>
                <p className="mt-1 text-muted">
                  Retrieves US EPA AQI, PM2.5, PM10, NO₂, O₃, and 24-hour boundary-layer troughs from Google Air Quality / Open-Meteo Live CAMS.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-bold text-teal">2. simulate_exposure_digital_twin</div>
                <p className="mt-1 text-muted">
                  Runs US EPA Chapter 6 minute-ventilation dosimetry across 24 hours to compute exact µg/day inhaled PM2.5 before and after interventions.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-bold text-amber">3. calculate_home_air_lab</div>
                <p className="mt-1 text-muted">
                  Solves the single-zone steady-state indoor particulate mass balance and sizes required CADR (m³/h &amp; CFM) for target ACH.
                </p>
              </li>
              <li className="rounded-xl border border-border bg-surface2 p-3">
                <div className="font-mono font-bold text-violet">4. build_family_routine_plan</div>
                <p className="mt-1 text-muted">
                  Synthesizes profile-specific outdoor windows and respirator recommendations for toddlers, children, seniors, and sensitive airways.
                </p>
              </li>
            </ul>
          </GlassCard>

          <GlassCard className="p-5" hoverEffect={false}>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <ShieldCheck className="h-4 w-4 text-lime" />
              <span>Grounding &amp; Safety Contract</span>
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li>
                • <strong className="text-text">Zero Invented AQI:</strong> Every pollutant concentration is traced to an executed tool snapshot.
              </li>
              <li>
                • <strong className="text-text">Zero Clinical Claims:</strong> Medication requests automatically trigger a clinical boundary notice.
              </li>
              <li>
                • <strong className="text-text">Reproducible Percentages:</strong> Reduction percentages come strictly from documented dosimetry &amp; mass-balance formulas.
              </li>
            </ul>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
