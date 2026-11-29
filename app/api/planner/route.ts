import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { getAiRateLimitPerMinute } from '@/lib/config/env';
import { createJsonPostHandler } from '@/lib/http/route-handler';
import { generateGroundedFamilyRoutinePlan } from '@/lib/planner/family-routine-planner';
import { validatePlannerRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = createJsonPostHandler({
  bucket: 'planner',
  limitPerMinute: getAiRateLimitPerMinute,
  validate: validatePlannerRequest,
  handle: async (input) => {
    const city = await getCityPollutionSnapshot(input.cityId);
    const plan = await generateGroundedFamilyRoutinePlan(city, { ...input, cityId: city.id });
    return { plan, city };
  },
  failureMessage: 'Failed to generate routine plan',
});
