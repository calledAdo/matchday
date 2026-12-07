import { config } from "../config";
import { timingSafeEqual } from 'node:crypto';
/** Real client IP: trusted from the Next proxy only when it presents PROXY_SECRET; otherwise the socket address. */
export function clientIp(req:{ip:string;headers:Record<string,string|string[]|undefined>}) {
  const secret=config.PROXY_SECRET, given=req.headers['x-matchday-proxy-secret'], ip=req.headers['x-matchday-client-ip'];
  if(secret && typeof given==='string' && typeof ip==='string' && given.length===secret.length && timingSafeEqual(Buffer.from(given),Buffer.from(secret))) return ip;
  return req.ip;
}

