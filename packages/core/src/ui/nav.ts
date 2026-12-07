export function activeNav(path:string,own:string|undefined,tab:string|null,phone:boolean) {
  if(path.startsWith('/m/')) return null;
  if(path==='/following') return 'Following';
  if(path==='/me' || path==='/portfolio') return 'Me';
  if(path==='/curators/new' || path==='/create') return phone?'Create':null;
  if(own && path===`/c/${own}`) return phone?'Create':'My curator page';
  if(path==='/curators' || path.startsWith('/c/')) return phone?null:'Discover curators';
  return 'Home';
}
