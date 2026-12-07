import { SWATCHES } from "../curators/types";

const groups: string[][] = [["#2F6BFF", "#4FB3FF"], ["#D92B2B", "#B3284D", "#FF6A1F"], ["#16C060", "#0FB5A0"], ["#FFB020", "#FF6A1F"]];
export function clash(left: string, right: string) {
  return left === right || groups.some(group => group.includes(left) && group.includes(right));
}
export function nearest(hex: string) {
  const distance = (other: string) => [1, 3, 5].reduce((sum, index) => sum + (parseInt(hex.slice(index,index+2),16)-parseInt(other.slice(index,index+2),16))**2,0);
  return SWATCHES.reduce((best, candidate) => distance(candidate.hex) < distance(best.hex) ? candidate : best);
}
export function resolved(left: string, right: string, alternate = "#F4F6FF") {
  const a = nearest(left);
  const home = nearest(right);
  const away = clash(a.hex,home.hex);
  const candidate = away ? nearest(alternate) : home;
  const b = clash(a.hex,candidate.hex) ? SWATCHES.find(item => !clash(a.hex,item.hex))! : candidate;
  return {a,b,away};
}
