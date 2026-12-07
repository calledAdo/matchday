import {describe, it, expect} from 'vitest';
import {config} from '../config';
import {clientIp} from './client-ip';

describe('clientIp', () => {
  it('trusts the forwarded IP only with the proxy secret', async () => {
    const previous = config.PROXY_SECRET;
    config.PROXY_SECRET = 's3cret-value';
    const base = { ip: '10.0.0.1', headers: { 'x-matchday-client-ip': '1.2.3.4' } as Record<string, string> };
    expect(clientIp(base)).toBe('10.0.0.1');
    expect(clientIp({ ...base, headers: { ...base.headers, 'x-matchday-proxy-secret': 'wrong-value!' } })).toBe('10.0.0.1');
    expect(clientIp({ ...base, headers: { ...base.headers, 'x-matchday-proxy-secret': 's3cret-value' } })).toBe('1.2.3.4');
    config.PROXY_SECRET = previous;
  });
});
