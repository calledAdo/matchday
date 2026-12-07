export function requestGw(request: Request) {
  const gw = Number(new URL(request.url).searchParams.get('gw'));
  return Number.isInteger(gw) && gw >= 1 && gw <= 38 ? gw : null;
}

