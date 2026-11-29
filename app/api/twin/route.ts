import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import { calculateExposureDigitalTwin } from '@/lib/exposure/digital-twin';
import { createJsonPostHandler } from '@/lib/http/route-handler';
import { validateTwinRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = createJsonPostHandler({
  bucket: 'twin',
  limitPerMinute: getApiRateLimitPerMinute,
  validate: validateTwinRequest,
  handle: async ({ cityId, input }) => {
    const city = await getCityPollutionSnapshot(cityId);
    return { comparison: calculateExposureDigitalTwin(city, input), city };
  },
  failureMessage: 'Failed to compute exposure simulation',
});
