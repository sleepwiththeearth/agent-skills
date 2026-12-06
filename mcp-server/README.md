# sleepwiththeearth-mcp

Read-only remote MCP server for Sleep with the Earth at `https://mcp.sleepwiththeearth.com/mcp`. A stateless Cloudflare Worker speaking Streamable HTTP: a fresh MCP server per request, JSON responses, no sessions, no storage, no auth, no logging of inputs.

```bash
npm ci
npm test            # astronomy against reference values, NOAA feed with the network mocked, JSON-RPC over the Worker
npm run typecheck
npx wrangler dev    # local server at http://localhost:8787/mcp
npm run stdio       # the same server over stdio
```

| File | What |
|---|---|
| `src/astronomy.ts` | Sun and Moon positions (Meeus), rise, set and twilight crossings, moon phase |
| `src/night.ts` | One night at one place, and the sky right now |
| `src/places.ts` | The built-in city table and time zone arithmetic |
| `src/geomagnetic.ts` | NOAA's planetary Kp feed, cached 15 minutes, last good reading kept for 24 hours |
| `src/content.ts` | The sound guide and the noise command |
| `src/server.ts` | Tool definitions |
| `src/index.ts`, `src/stdio.ts` | Worker and stdio entries |
| `test/reference.json` | US Naval Observatory and JPL DE421 reference values |

Deploy: `npx wrangler deploy` (custom domain mcp.sleepwiththeearth.com). GET / redirects to https://sleepwiththeearth.com/mcp.
