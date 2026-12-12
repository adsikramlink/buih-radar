// Buih Radar model — implied value for protocols that record no token yet.
// implied = TVL x category multiple x momentum x seasoning x breadth
// Category multiple = median mcap/TVL of live-token protocols in the same
// category (snapshot's own figures), shrunk toward the global median and
// clamped. Momentum from change_7d, seasoning from listed_at age: a protocol
// that has run long with no token has more unpriced history to reward.
export interface Proto { slug:string; name:string; category:string|null; chains:string[];
  tvl_usd:number; change_7d:number|null; mcap_usd:number|null; listed_at:string|null;
  gecko_id:string|null; symbol:string|null }
export interface Snap { as_of:string; source:string; floor_usd:number; protocols:Proto[]; watchlist:string[] }

export function parseSnapshot(text:string):Snap { return JSON.parse(text) as Snap }

const EXCLUDE = new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX']);
const median = (a:number[]) => { const s=[...a].sort((x,y)=>x-y); return s.length? s[Math.floor(s.length/2)]! : 0.2 };

export function buildRadar(snap:Snap) {
  const live = snap.protocols.filter(p=>p.mcap_usd && p.tvl_usd>0);
  const globalMult = median(live.map(p=>p.mcap_usd!/p.tvl_usd));
  const byCat = new Map<string,number[]>();
  for (const p of live) { const c=p.category??'Other'; (byCat.get(c)??byCat.set(c,[]).get(c)!).push(p.mcap_usd!/p.tvl_usd) }
  const mult = (c:string|null) => {
    const arr = byCat.get(c??'Other') ?? [];
    const m = arr.length>=3 ? median(arr) : globalMult;
    const shrunk = 0.65*m + 0.35*globalMult;
    return Math.min(2.5, Math.max(0.03, shrunk));
  };
  const asOf = Date.parse(snap.as_of);
  const watch = new Set(snap.watchlist);
  const scored = snap.protocols
    .filter(p=>!p.gecko_id && !p.symbol)
    .filter(p=>watch.has(p.slug) || !EXCLUDE.has(p.category??''))
    .map(p=>{
      const ageDays = p.listed_at ? Math.max(0,(asOf-Date.parse(p.listed_at))/864e5) : 180;
      const momentum = 1 + Math.max(-0.35, Math.min(0.6, (p.change_7d??0)/100)) * 0.8;
      const seasoning = 0.75 + 0.5*Math.min(1, ageDays/730);
      const breadth = 1 + 0.04*Math.min(10, p.chains.length-1);
      const m = mult(p.category);
      const implied = Math.max(1000, Math.round(p.tvl_usd * m * momentum * seasoning * breadth));
      const risk = p.tvl_usd>=snap.floor_usd ? (ageDays>365?'Established':'Watch') : 'Early';
      return { p, implied, m, momentum, seasoning, breadth, ageDays:Math.round(ageDays), risk,
               watch: watch.has(p.slug) };
    })
    .sort((a,b)=>b.implied-a.implied);
  // Board: top 160, but every watchlist slug must appear.
  const picked = scored.slice(0,160);
  for (const s of scored) if (s.watch && !picked.includes(s)) picked.push(s);
  picked.sort((a,b)=>b.implied-a.implied);
  const board = picked.map((s,i)=>({
    slug:s.p.slug, name:s.p.name, rank:i+1, implied_value_usd:s.implied,
    category:s.p.category??'Other', chains:s.p.chains, tvl_usd:s.p.tvl_usd,
    change_7d:s.p.change_7d, listed_at:s.p.listed_at, age_days:s.ageDays,
    multiple:+s.m.toFixed(3), momentum:+s.momentum.toFixed(3),
    seasoning:+s.seasoning.toFixed(3), breadth:+s.breadth.toFixed(3),
    risk:s.risk, watchlist:s.watch, farm_steps:farmSteps(s.p, s.risk),
  }));
  const radar = { as_of:snap.as_of, source:snap.source, floor_usd:snap.floor_usd,
    total:snap.protocols.length, watchlist_size:snap.watchlist.length,
    early_size:board.filter(r=>!r.watchlist).length,
    live_size:live.length, global_multiple:+globalMult.toFixed(3), rows:board };
  return { board, radar };
}

function farmSteps(p:Proto, risk:string):string[] {
  const chain = p.chains[0] ?? 'its main chain';
  const cat = p.category ?? 'protocol';
  const size = p.tvl_usd>=1e9 ? '$500-$2,000' : p.tvl_usd>=1e8 ? '$200-$1,000' : '$50-$300';
  const horizon = risk==='Early' ? '6-10 weeks' : '8-12 weeks';
  const act:Record<string,string> = {
    'Dexs':`Swap ${size} through ${p.name} on ${chain} weekly and add a small LP position; volume and LP depth are what a points program would read.`,
    'Lending':`Supply ${size} on ${p.name} (${chain}), borrow a small amount against it and repay; both sides of the book usually count.`,
    'Yield':`Deposit ${size} into a ${p.name} vault on ${chain} and let it compound; avoid churn, duration is the signal.`,
    'RWA':`Hold ${size} of a ${p.name} RWA position on ${chain} and complete any KYC the issuer asks for; identity is often the gate.`,
    'Risk Curators':`Allocate ${size} to a ${p.name}-curated vault on ${chain}; curator vaults track depositors by wallet and time.`,
    'Onchain Capital Allocator':`Deposit ${size} into ${p.name} on ${chain} and stay through one rebalance cycle; allocator points reward patience.`,
    'Derivatives':`Trade small size on ${p.name} (${chain}) weekly, ${size} margin, never levered beyond comfort; volume tiers matter.`,
    'CDP':`Mint a small stablecoin position on ${p.name} (${chain}) with ${size} collateral and keep health factor above 1.5.`,
  };
  const main = act[cat] ?? `Use ${p.name} on ${chain} with ${size} in its core ${cat} flow, weekly, and keep the position open rather than farming and fleeing.`;
  return [
    `Set up a fresh wallet on ${chain}, bridge ${size} plus gas, and bookmark ${p.name}'s official app from its own site only.`,
    main,
    `Repeat one real action every week for ${horizon}; consistency across snapshots beats one big deposit.`,
    `Join ${p.name}'s Discord/X, claim any testnet, quest or points badges, and link the same wallet everywhere.`,
    `Track TVL weekly: if ${p.name} TVL falls 30% or a token is announced, reassess before adding more capital.`,
    `Budget: ${size} capital at risk plus roughly $5-$20 gas total; never farm with money you cannot leave locked.`,
  ];
}

export function boardIssue(board:any[], snap:Snap):string|null {
  if (board.length<100) return `only ${board.length} rows`;
  const slugs = new Set(board.map(r=>r.slug));
  for (const w of snap.watchlist) if (!slugs.has(w)) return `watchlist missing ${w}`;
  for (let i=1;i<board.length;i++) if (board[i].implied_value_usd>board[i-1].implied_value_usd) return 'not sorted';
  for (const r of board) for (const s of r.farm_steps) if (s.length<20||s.length>600) return `farm step length ${r.slug}`;
  return null;
}

export function dataScript(radar:any):string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
