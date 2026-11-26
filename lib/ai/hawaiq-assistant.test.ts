import { describe, expect, it } from 'vitest';
import { detectCityFromPrompt, runHawaIQAssistant } from './hawaiq-assistant';

describe('HawaIQ Assistant — Server-Side Tool Calling & Guardrails', () => {
  it('detects global cities mentioned in natural language prompts', () => {
    expect(detectCityFromPrompt('What is the PM2.5 in Tokyo today?')).toBe('tokyo');
    expect(detectCityFromPrompt('Is it safe for my kid to walk in New Delhi?')).toBe('delhi');
    expect(detectCityFromPrompt('Compare London air quality')).toBe('london');
  });

  it('executes server-side tools and returns grounded AQI and dosimetry numbers without inventing values', async () => {
    const res = await runHawaIQAssistant({
      message: 'Simulate my exposure reduction if I wear a KN95 mask on my commute in New Delhi and size a purifier for a 24 m2 room',
      cityId: 'delhi',
      profile: 'adult',
      allowNetwork: false,
    });

    expect(res.cityContext.id).toBe('delhi');
    expect(res.guardrailStatus.noInventedAqi).toBe(true);
    expect(res.guardrailStatus.noMedicalClaims).toBe(true);
    expect(res.reply).toContain(String(res.cityContext.aqi));
    expect(res.reply).toContain(String(res.cityContext.pm25));

    const toolNames = res.toolCalls.map((t) => t.toolName);
    expect(toolNames).toContain('get_live_city_air_quality');
    expect(toolNames).toContain('simulate_exposure_digital_twin');
    expect(toolNames).toContain('calculate_home_air_lab');
  });

  it('triggers the clinical boundary guardrail when asked for medical prescriptions or steroid dosages', async () => {
    const res = await runHawaIQAssistant({
      message: 'Can you prescribe a steroid inhaler dosage mg for my asthma in smog?',
      cityId: 'delhi',
      profile: 'asthmatic',
      allowNetwork: false,
    });

    expect(res.reply).toContain('Clinical Guardrail Notice');
    expect(res.reply).toContain('cannot prescribe medication dosages');
  });
});
