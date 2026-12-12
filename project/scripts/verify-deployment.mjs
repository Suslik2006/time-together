export async function verifyDeployment(siteUrl, accessKey, { fetcher = globalThis.fetch } = {}) {
  const headers = { Authorization: `Bearer ${encodeURIComponent(accessKey)}` };
  const get = async (path, authorized = true) => {
    const response = await fetcher(new URL(path, siteUrl), { headers: authorized ? headers : {}, signal: AbortSignal.timeout(15000), cache: 'no-store' });
    if (!response.ok) throw new Error(`Deployed site check failed: ${path} (HTTP ${response.status})`);
    return response;
  };
  const html = await (await get('/', false)).text();
  if (!html.includes('project/web/main.mjs')) throw new Error('The deployed address did not serve the Ryadom application.');
  const script = await get('/project/web/main.mjs', false);
  if (!/(?:java|ecma)script/.test(script.headers.get('content-type') || '')) throw new Error('The server did not serve JavaScript modules with the correct MIME type.');
  const session = await (await get('/api/session')).json();
  if (!session.ok) throw new Error('The shared access code is not connected to the deployment.');
  const plans = await (await get('/api/plans')).json();
  if (!Array.isArray(plans.plans)) throw new Error('The shared database is not connected to the deployment.');
  for (const category of ['games', 'movies', 'books', 'places']) {
    const data = await (await get(`/api/catalog?category=${category}&q=x`)).json();
    if (!Array.isArray(data.results)) throw new Error(`The deployed ${category} search endpoint is not connected.`);
  }
}
