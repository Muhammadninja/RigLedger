import { createBillingHandler } from '../server/billing.mjs';
// Fail closed until a distribution-specific sandbox verifier is configured.
export const POST = createBillingHandler({});
