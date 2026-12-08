import { ImageResponse } from 'next/og';
import font from '../../../../../features/sharing/font/BarlowCondensed-Bold.json';
import { LineupCard } from '../../../../../features/sharing/lineup-card';
import { cardData, lineupData } from '../../../../../features/sharing/card-data';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await cardData(id);
  if (!card) return new Response(null, { status: 404 });
  const lineup = await lineupData(card);
  if (lineup) {
    return new ImageResponse(<LineupCard card={card} lineup={lineup}/>, {
      width: 1200, height: 630,
      fonts: [{ name: 'Barlow', data: Buffer.from(font.base64, 'base64'), weight: 700 }],
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' },
    });
  }
  const lime = '#D7FF3A';
  return new ImageResponse(
    <div style={{ display:'flex', flexDirection:'column', justifyContent:'space-between', width:'100%', height:'100%',
      padding:'46px 58px 50px', background:'#0F1530', color:'#F4F6FF', borderTop:'12px solid ' + lime }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div style={{ display:'flex', fontSize:42, fontWeight:700, letterSpacing:-2 }}>matchday<span style={{ color:lime }}>.</span></div>
        <div style={{ display:'flex', fontSize:25, color:'#C0C9E5', letterSpacing:2 }}>{card.label}</div>
      </div>
      <div style={{ display:'flex', flexDirection:'column', height:430, justifyContent:'space-between' }}>
        <div style={{ display:'flex', fontSize:card.title.length > 70 ? 48 : 68, lineHeight:1.08, fontWeight:700, letterSpacing:-2, lineClamp:3 }}>{card.title}</div>
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div style={{ display:'flex', fontSize:22, color:'#C0C9E5', letterSpacing:2 }}>OPENING PRICES</div>
          <div style={{ display:'flex', gap:20 }}>
            {card.sides.map((side, index) => <div key={index} style={{ display:'flex', flexDirection:'column', width:532, padding:'18px 24px',
              borderTop:'6px solid ' + side.color, background:'#1A2350' }}>
              <span style={{ fontSize:25, lineClamp:1 }}>{side.name}</span>
              <span style={{ fontSize:54, fontWeight:700 }}>{side.price}¢</span>
            </div>)}
          </div>
        </div>
      </div>
    </div>,
    { width:1200, height:630, headers:{ 'Cache-Control':'public, max-age=60, s-maxage=60' } },
  );
}
