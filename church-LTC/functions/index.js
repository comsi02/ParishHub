import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { createLtcApi } from './ltc.js';
import { updateSchedule } from './publish.js';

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

/** 막차가 끝난 새벽에 새 시간표를 확인합니다. */
export const updateGtfs = onSchedule(
  { region: 'northamerica-northeast1', schedule: '30 3 * * *', timeZone: 'America/Toronto', memory: '1GiB', timeoutSeconds: 540, maxInstances: 1, retryCount: 3, minBackoffSeconds: 600 },
  async () => logger.info(await updateSchedule(process.env.GCLOUD_PROJECT)),
);
