import { getApiRateLimitPerMinute } from '@/lib/config/env';
import { calculateHomeAirLab } from '@/lib/home-lab/indoor-air-lab';
import { createJsonPostHandler } from '@/lib/http/route-handler';
import { validateHomeLabRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = createJsonPostHandler({
  bucket: 'home-lab',
  limitPerMinute: getApiRateLimitPerMinute,
  validate: validateHomeLabRequest,
  handle: (input) => ({ result: calculateHomeAirLab(input) }),
  failureMessage: 'Failed to calculate Home Air Lab scenario',
});
