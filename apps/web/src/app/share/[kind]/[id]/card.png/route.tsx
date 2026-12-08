import { ImageResponse } from 'next/og';
import { cardData } from '../../../../../features/sharing/card-data';
import { nearest } from '@matchday/core/ui/colors';

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (kind !== 'market' && kind !== 'curator') return new Response(null, { status: 404 });
  const card = await cardData(kind, id);
  if (!card) return new Response(null, { status: 404 });
  const lime = '#D7FF3A';
  const accent = card.kind === 'curator' ? card.avatar : lime;
  return new ImageResponse(
    <div style={{ display:'flex', flexDirection:'column', justifyContent:'space-between', width:'100%', height:'100%',
      padding:'46px 58px 50px', background:'#0F1530', color:'#F4F6FF', borderTop:'12px solid ' + accent }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div style={{ display:'flex', fontSize:42, fontWeight:700, letterSpacing:-2 }}>matchday<span style={{ color:lime }}>.</span></div>
        <div style={{ display:'flex', fontSize:25, color:'#C0C9E5', letterSpacing:2 }}>{card.kind === 'market' ? card.label : 'CURATOR'}</div>
      </div>
      {card.kind === 'market' ? <div style={{ display:'flex', flexDirection:'column', height:430, justifyContent:'space-between' }}>
        <div style={{ display:'flex', fontSize:card.title.length > 70 ? 48 : 68, lineHeight:1.08, fontWeight:700, letterSpacing:-2, lineClamp:3 }}>{card.title}</div>
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div style={{ display:'flex', fontSize:22, color:'#C0C9E5', letterSpacing:2 }}>OPENING PRICES</div>
          <div style={{ display:'flex', gap:20 }}>
            {card.sides.map((side, index) => <div key={index} style={{ display:'flex', flexDirection:'column', width:532, padding:'18px 24px',
              borderTop:'6px solid ' + side.color, background:'#1A2350' }}>
              <span style={{ fontSize:25, lineClamp:1 }}>{side.name}</span>
              <span style={{ fontSize:54, fontWeight:700 }}>{side.price.toFixed(1)}¢</span>
            </div>)}
          </div>
        </div>
      </div> : <div style={{ display:'flex', flexDirection:'column', height:400, justifyContent:'space-around' }}>
        <div style={{ display:'flex', alignItems:'center', gap:32 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'center', width:146, height:146, borderRadius:73, background:accent,
            color:nearest(accent).ink, fontWeight:700, fontSize:58 }}>{card.initials}</div>
          <div style={{ display:'flex', flex:1, fontSize:72, letterSpacing:-3, lineHeight:1.05, fontWeight:700 }}>{card.title}</div>
        </div>
        <div style={{ display:'flex', fontSize:36, lineHeight:1.24, paddingTop:22, borderTop:'2px solid #39446E', lineClamp:3 }}>{card.description}</div>
      </div>}
    </div>,
    { width:1200, height:630, headers:{ 'Cache-Control':'public, max-age=60, s-maxage=60' } },
  );
}
