import { createHandler } from '../server/lead-hunter/handler.mjs';

// Keep the raw body intact for signed automation callbacks.
export const config = { api: { bodyParser: false } };
export default createHandler();
