import { Hono } from 'hono';

interface StreamResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}

export function createApp() {
  const app = new Hono();

  // OMDB search endpoint - API key kept secure on backend
  app.get('/api/omdb/search', async (c) => {
    try {
      const title = c.req.query('t');
      const year = c.req.query('y');
      const type = c.req.query('type');
      const imdbId = c.req.query('i');

      if (!title && !imdbId) {
        return c.json({ error: 'Missing search parameter' }, 400);
      }

      // Get API key from environment
      const OMDB_KEY = process.env.OMDB_KEY;
      if (!OMDB_KEY) {
        console.error('OMDB_KEY not set in environment');
        return c.json({ error: 'API key not configured' }, 500);
      }
      console.log('Using OMDB_KEY:', OMDB_KEY.substring(0, 4) + '***');
      const OMDB_BASE = 'https://www.omdbapi.com/';
      const params = new URLSearchParams({ apikey: OMDB_KEY });

      if (title) params.append('t', title);
      if (imdbId) params.append('i', imdbId);
      if (year) params.append('y', year);
      if (type && type !== 'all') params.append('type', type);

      console.log('OMDB request:', `${OMDB_BASE}?${params.toString().substring(0, 60)}...`);
      const res = await fetch(`${OMDB_BASE}?${params}`);
      const data = await res.json();

      if (data.Response === 'True') {
        // Add poster URL using backend's API key
        if (data.imdbID) {
          data.Poster = `http://img.omdbapi.com/?apikey=${OMDB_KEY}&i=${data.imdbID}`;
        }
        return c.json(data);
      }

      return c.json({ error: data.Error || 'Not found' }, 404);
    } catch (err) {
      console.error('OMDB error:', err);
      return c.json({ error: 'Search failed' }, 500);
    }
  });

  // Poster image endpoint - redirect to OMDB
  app.get('/api/poster/:imdbId', async (c) => {
    try {
      const imdbId = c.req.param('imdbId');
      if (!imdbId) {
        return c.json({ error: 'Missing imdbId' }, 400);
      }
      
      const key = process.env.OMDB_KEY;
      if (!key) {
        console.error('OMDB_KEY not set');
        return c.json({ error: 'OMDB key not configured' }, 500);
      }
      
      const posterUrl = `https://img.omdbapi.com/?apikey=${key}&i=${imdbId}&type=movie`;
      console.log('Redirecting to OMDB poster:', posterUrl.replace(key, '***'));
      return c.redirect(posterUrl, 302);
    } catch (err) {
      console.error('Poster redirect error:', err);
      return c.json({ error: 'Failed to redirect to poster' }, 500);
    }
  });

  // PPV data endpoint
  app.get('/api/ppv', async (c) => {
    try {
      const { PPV_STREAMS } = await import('../src/ppvData');
      return c.json({ data: PPV_STREAMS, success: true });
    } catch (err) {
      console.error('PPV error:', err);
      return c.json({ error: 'Failed to load PPV data' }, 500);
    }
  });

  // Streaming source endpoints - keep sensitive URLs on backend
  app.get('/api/streams/manifest', async (c) => {
    try {
      const MANIFEST_URLS = [
        process.env.MANIFEST_URL_1 || 'https://pengu.uk/%7B%22auth_token%22%3A%2246UZ76T76tmn5aSNZp9kzDXYtyn89Fh_2JvExlgiZtI%22%7D',
        process.env.MANIFEST_URL_2 || 'https://cncverse.dpdns.org/u/p_aea9adv2j73xlu',
        process.env.MANIFEST_URL_3 || 'https://st.111477.xyz/config/aHR0cHM6Ly9hLjExMTQ3Ny54eXov',
        process.env.MANIFEST_URL_4 || 'https://hdhub.thevolecitor.qzz.io/eyJ0b3Jib3giOiJ1bnNldCIsInF1YWxpdGllcyI6IjIxNjBwLDEwODBwLDcyMHAiLCJzb3J0IjoiZGVzYyIsImNhdGFsb2dzIjoiIn0'
      ];
      return c.json({ urls: MANIFEST_URLS, success: true });
    } catch (err) {
      console.error('Manifest error:', err);
      return c.json({ error: 'Failed to load streams' }, 500);
    }
  });

  // Proxy stream search through backend to avoid CORS
  app.get('/api/streams/search', async (c) => {
    try {
      const id = c.req.query('id');
      const type = c.req.query('type') || 'movie';
      const season = c.req.query('season') || '1';
      const episode = c.req.query('episode') || '1';

      if (!id) {
        return c.json({ error: 'Missing id parameter' }, 400);
      }

      let endpoint = `/stream/movie/${id}.json`;
      if (type === 'series') {
        endpoint = `/stream/series/${id}:${season}:${episode}.json`;
      }

      const MANIFEST_URLS = [
        process.env.MANIFEST_URL_1 || 'https://pengu.uk/%7B%22auth_token%22%3A%2246UZ76T76tmn5aSNZp9kzDXYtyn89Fh_2JvExlgiZtI%22%7D',
        process.env.MANIFEST_URL_2 || 'https://cncverse.dpdns.org/u/p_aea9adv2j73xlu',
        process.env.MANIFEST_URL_3 || 'https://st.111477.xyz/config/aHR0cHM6Ly9hLjExMTQ3Ny54eXov',
        process.env.MANIFEST_URL_4 || 'https://hdhub.thevolecitor.qzz.io/eyJ0b3Jib3giOiJ1bnNldCIsInF1YWxpdGllcyI6IjIxNjBwLDEwODBwLDcyMHAiLCJzb3J0IjoiZGVzYyIsImNhdGFsb2dzIjoiIn0'
      ];

      // Try all APIs in parallel from backend
      const promises = MANIFEST_URLS.map(url =>
        fetch(`${url}${endpoint}`)
          .then(r => r.ok ? r.json() : null)
          .then(data => data?.streams || [])
          .catch(err => {
            console.error(`Error fetching from ${url}:`, err);
            return [];
          })
      );

      const results = await Promise.all(promises);
      const allStreams = results.flat();

      // Deduplicate by URL
      const seen = new Set<string>();
      const deduped = allStreams.filter(stream => {
        const url = stream.url || stream.externalUrl || '';
        if (seen.has(url)) return false;
        if (url) seen.add(url);
        return true;
      });

      return c.json({ streams: deduped, success: true });
    } catch (err) {
      console.error('Stream search error:', err);
      return c.json({ error: 'Failed to search streams', streams: [] }, 500);
    }
  });

  return app;
}

export default createApp();
