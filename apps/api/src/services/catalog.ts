import { listWeeks as sqlListWeeks, listRegistries as sqlListRegistries, registryBySpec as sqlRegistryBySpec } from "../db/queries/markets";
import { marketHistory as sqlMarketHistory } from "../db/queries/price_points";
import { tradeSelect as sqlTradeSelect } from "../db/queries/trades";
import { walletMarkets as sqlWalletMarkets } from "../db/queries/lp_events";
import { listWithStats as sqlListWithStats, byId as sqlById, insert as sqlInsert } from "../db/queries/curators";
import { walletFollowing as sqlWalletFollowing, follow as sqlFollow, unfollow as sqlUnfollow } from "../db/queries/follows";
import { db } from '../db/pool';

export function health() {
  return db.query('SELECT 1');
}

export function weeks() {
  return db.query(sqlListWeeks);
}

export function registries(gw:number|'all') {
  return db.query(sqlListRegistries,[gw==='all'?null:gw]);
}

export function registry(id:string) {
  return db.query(sqlRegistryBySpec,[id]);
}

export function history(id:string) {
  return db.query(sqlMarketHistory,[id]);
}

export function marketTrades(id:string,limit:number) {
  return db.query(`${sqlTradeSelect} WHERE spec_id=$1 ORDER BY slot DESC LIMIT $2`,[id,limit]);
}

export function walletTrades(wallet:string) {
  return db.query(`${sqlTradeSelect} WHERE wallet=$1 ORDER BY slot`,[wallet]);
}

export function liquidity(wallet:string) {
  return db.query(sqlWalletMarkets,[wallet]);
}

export function following(wallet:string) {
  return db.query(sqlWalletFollowing,[wallet]);
}

export function curators() {
  return db.query(sqlListWithStats);
}

export function curator(id:string) {
  return db.query(sqlById,[id]);
}

export function createCurator(owner:string,name:string,avatar:string,bio:string) {
    const id=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'curator';
    return db.query(sqlInsert,[id,name,name.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase(),avatar,bio,owner]);
}

export function setFollowing(owner:string,curatorId:string,follow:boolean) {
  return db.query(follow?sqlFollow:sqlUnfollow,[owner,curatorId]);
}
