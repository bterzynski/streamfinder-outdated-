// Netlify Functions handler - requires Node ESM setup
// This wraps the Hono app to work with Netlify Functions

const { createApp } = require('../../api/app.js');

const app = createApp();

exports.handler = async (event) => {
  try {
    const path = event.path || '/';
    const method = event.httpMethod || 'GET';
    const headers = new Headers(event.headers || {});
    
    // Build URL with actual origin
    const protocol = event.headers['x-forwarded-proto'] || 'https';
    const host = event.headers['x-forwarded-host'] || event.headers['host'] || 'localhost';
    const queryString = event.rawQuery ? `?${event.rawQuery}` : '';
    const url = `${protocol}://${host}${path}${queryString}`;
    
    console.log('Processing request:', method, path);
    
    // Create request body
    let body = undefined;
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
    const responseHeaders = {};
    
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    return {
      statusCode: response.status,
      headers: responseHeaders,
      body: responseBody,
    };
  } catch (err) {
    console.error('API error:', err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Internal server error: ' + err.message }),
    };
  }
};
