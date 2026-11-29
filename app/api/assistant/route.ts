import { runHawaIQAssistant } from '@/lib/ai/hawaiq-assistant';
import { getAiRateLimitPerMinute } from '@/lib/config/env';
import { createJsonPostHandler } from '@/lib/http/route-handler';
import { validateAssistantRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export const POST = createJsonPostHandler({
  bucket: 'assistant',
  limitPerMinute: getAiRateLimitPerMinute,
  validate: validateAssistantRequest,
  handle: (input) => runHawaIQAssistant(input),
  failureMessage: 'Assistant processing failed',
});
