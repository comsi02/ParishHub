import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { createLtcApi } from './ltc.js';

const api = createLtcApi({ onError: (error) => logger.error('LTC feed failed', { error: error.message }) });

export const ltcApi = onRequest(
  { region: 'northamerica-northeast1', timeoutSeconds: 20, maxInstances: 5 },
  async (request, response) => {
    if (request.method !== 'GET') return response.status(405).json({ error: 'GET 요청만 허용됩니다.' });
    const result = await api(new URL(request.originalUrl || request.url, 'http://localhost'));
    response.set('Cache-Control', result.cache);
    return response.status(result.status).json(result.body);
  },
);
