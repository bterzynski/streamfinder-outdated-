import { createApp } from '../../api/app';

const app = createApp();

export default async (event: any) => {
  try {
    const path = event.path || '/';
    const method = event.httpMethod || 'GET';
    const headers = new Headers(event.headers || {});
    
    // Build URL for the request
    const url = `http://localhost${path}${event.rawQuery || ''}`;
    
    // Create request body
    let body: any = undefined;
    if (event.body) {
      body = event.isBase64Encoded 
        ? Buffer.from(event.body, 'base64').toString()
        : event.body;
    }

    const request = new Request(url, {
      method,
      headers,
      body,
    });

    const response = await app.fetch(request);
    const responseBody = await response.text();
    const responseHeaders: any = {};
    
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    return {
      statusCode: response.status,
      headers: responseHeaders,
      body: responseBody,
    };
  } catch (err: any) {
    console.error('API error:', err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};
