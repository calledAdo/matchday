import type { Lineup, MarketCard } from './card-data';

const lime = '#E1FF42';
const positions = ['GK', 'DEF', 'MID', 'FWD'];
type Side = Lineup['sides'][number];
type Player = Side['players'][number];

function Shirt({ player, size }: { player: Player; size: number }) {
  const [home, trim] = player.team_colors;
  return <svg width={size} height={size} viewBox="0 0 48 52">
    <path d="M15 4 4 10 1 21l9 5 5-7v29h18V19l5 7 9-5-3-11-11-6q-9 8-18 0Z" fill={home} stroke="#D7DEE7" strokeWidth="1.5"/>
    <path d="M15 4q9 8 18 0l-2 5q-7 6-14 0Z" fill={trim}/>
  </svg>;
}

function TeamSheet({ side, xi, count }: { side: Side; xi: boolean; count: number }) {
  const name = (player: Player) => player.label + (player.captain ? ' (C)' : '');
  const players = [...side.players].sort((a, b) => positions.indexOf(a.position) - positions.indexOf(b.position));
  if (xi) {
    const groups = positions.map(position => ({
      position, names: players.filter(p => p.position === position).map(name),
    }));
    const dense = groups.some(g => g.names.join('  ·  ').length > 83);
    return <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-around' }}>
      {groups.map(({ position, names }) => <div key={position} style={{ display: 'flex', alignItems: 'baseline', borderTop: '1px solid #596071', paddingTop: 4 }}>
        <span style={{ width: 62, fontSize: 24, color: '#BBC4D3' }}>{position}</span>
        <span style={{ width: 451, fontSize: dense ? 28 : 34, lineHeight: 1.05 }}>{names.join('  ·  ')}</span>
      </div>)}
    </div>;
  }
  return <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
    {players.map(player => <div key={player.id} style={{ display: 'flex', alignItems: 'center', height: 260 / count,
      borderTop: '1px solid #596071', gap: 14 }}>
      <Shirt player={player} size={count > 3 ? 36 : 54}/>
      <span style={{ flex: 1, fontSize: name(player).length > 27 ? 27 : count > 3 ? 34 : 43, lineHeight: 1 }}>{name(player)}</span>
      <span style={{ fontSize: 24, color: '#C4CBD8' }}>{player.position}</span>
    </div>)}
  </div>;
}

export function LineupCard({ card, lineup }: { card: MarketCard; lineup: Lineup }) {
  const { sides, xi, faceoff } = lineup;
  const [left, right] = sides;
  const count = Math.max(left.players.length, right.players.length);
  const format = left.players.length === 5 && right.players.length === 5 ? '5-A-SIDE' : left.players.length + ' v ' + right.players.length;
  const headerHeight = faceoff ? 139 : xi ? 98 : 123;
  return <div style={{ width: 1200, height: 630, display: 'flex', flexDirection: 'column', background: '#101520', color: '#F8F7EF', fontFamily: 'Barlow', fontWeight: 700 }}>
    <div style={{ height: 70, padding: '0 40px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <span style={{ fontSize: 45 }}>matchday.</span><span style={{ fontSize: 28, color: lime }}>GW {card.gw}　 /　 {format}</span>
    </div>
    <div style={{ display: 'flex', height: headerHeight, alignItems: 'center', background: right.color.hex }}>
      <svg width="660" height={headerHeight} style={{ position: 'absolute', left: 0, top: 0 }} viewBox={`0 0 660 ${headerHeight}`}>
        <path d={`M0 0H650L605 ${headerHeight}H0Z`} fill={left.color.hex}/>
        <path d={`M636 0L591 ${headerHeight}M627 0L582 ${headerHeight}`} stroke={left.color.ink} opacity="0.22" strokeWidth="2"/>
      </svg>
      {sides.map((side, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', width: 600, paddingLeft: i ? 68 : 38, paddingRight: 28,
        color: side.color.ink, fontSize: side.name.length > 26 ? 43 : side.name.length > 16 ? 54 : 72, lineHeight: 1, textTransform: 'uppercase' }}>{side.name}</div>)}
      <div style={{ position: 'absolute', left: 598, top: (headerHeight - 54) / 2, width: 54, height: 54, borderRadius: 27,
        display: 'flex', alignItems: 'center', justifyContent: 'center', background: lime, color: '#151924', fontSize: 28 }}>VS</div>
    </div>
    <div style={{ display: 'flex', flex: 1 }}>
      {sides.map((side, i) => <div key={i} style={{ display: 'flex', width: 600, flexDirection: 'column', padding: '10px 38px',
        background: i ? '#251D2B' : '#141E32' }}>
        {faceoff && <div style={{ display: 'flex', alignItems: 'center', flex: 1, gap: 36, paddingLeft: 25 }}>
          <Shirt player={side.players[0]} size={170}/>
          <span style={{ fontSize: 36 }}>{side.players[0].team_short}　/　{side.players[0].position}</span>
        </div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 25, height: faceoff ? 82 : 68 }}>
          <span style={{ fontSize: 52 }}>{card.sides[i].price}¢</span>
          <span style={{ fontSize: 26, color: i ? '#FFB7BF' : '#ABC4FF' }}>{i ? 'WIN OR TIE' : 'TO WIN'}</span>
        </div>
        {!faceoff && <TeamSheet side={side} count={count} xi={xi}/>}
      </div>)}
    </div>
    <div style={{ display: 'flex', height: 73, padding: '0 40px', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #434957', fontSize: 29 }}>
      <span>Curated by {lineup.curator}</span><span style={{ color: lime }}>OPENING PRICES</span>
    </div>
  </div>;
}
