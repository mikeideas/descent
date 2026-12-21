import { describe, it, expect } from 'vitest';
// @ts-expect-error plain JS worker
import gate from './index.js';

const assets = { fetch: async () => new Response('GAME') };
const hit = (env: object, o: { pw?: string; cookie?: string } = {}) => gate.fetch(new Request('https://x.test/', o.pw !== undefined
  ? { method: 'POST', body: new URLSearchParams({ password: o.pw }) } : { headers: o.cookie ? { cookie: o.cookie } : {} }), { ASSETS: assets, ...env }) as Promise<Response>;
const login = async (env: object, pw: string) => { const r = await hit(env, { pw }); return { status: r.status, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] }; };

describe('the password gate', () => {
  it('lets the secret in and nobody else; the cookie keeps you in', async () => {
    const env = { GAME_PASSWORD: 'test-one' };
    expect(await (await hit(env)).text()).not.toContain('GAME');
    expect((await login(env, 'wrong')).status).toBe(401);
    expect((await login(env, '')).status).toBe(401);
    const ok = await login(env, 'test-one');
    expect(ok.status).toBe(303);
    expect(await (await hit(env, { cookie: ok.cookie })).text()).toBe('GAME');
  });
  it('changing the secret logs everyone out', async () => {
    const { cookie } = await login({ GAME_PASSWORD: 'test-one' }, 'test-one');
    expect(await (await hit({ GAME_PASSWORD: 'test-two' }, { cookie })).text()).not.toContain('GAME');
    expect((await login({ GAME_PASSWORD: 'test-two' }, 'test-one')).status).toBe(401);
  });
});
