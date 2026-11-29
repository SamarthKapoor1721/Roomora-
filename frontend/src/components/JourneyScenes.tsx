import RoomoraBuilding from './RoomoraBuilding';

type SceneProps = { visible: boolean };
const paper = '#f5efda', ink = '#295242', gold = '#edb773', mint = '#a9cfaa';

function Applications() {
  return <g>
    <path d="M65 178h110l23 23h129v113H65z" fill="#769d7f"/>
    <g className="fj-file-drop">
      <rect x="109" y="67" width="173" height="210" rx="9" fill={paper}/>
      <circle cx="149" cy="115" r="19" fill={mint}/><circle cx="149" cy="110" r="6" fill={ink}/><path d="M137 126q12-20 24 0" fill={ink}/>
      <path d="M185 105h69m-69 14h43M133 159h122m-122 18h95m-95 18h110" stroke="#89a393" strokeWidth="5" strokeLinecap="round"/>
    </g>
    <path d="M54 216q0-8 9-8h110l16 13h145l-15 94H69z" fill={gold}/>
    <text x="97" y="275" fill="#513f2b" fontSize="18" letterSpacing="3">APPLICATIONS</text>
  </g>;
}

function RentAndLeases() {
  return <g transform="rotate(-5 195 190)">
    <rect x="81" y="51" width="218" height="265" rx="9" fill="#97ad96"/>
    <rect x="72" y="43" width="218" height="265" rx="9" fill={paper}/>
    <text x="96" y="85" fill={ink} fontSize="20" fontWeight="700">Rental agreement</text>
    <path d="M97 111h161m-161 17h127m-127 17h152m-152 18h91M98 252h108" stroke="#a6b2a0" strokeWidth="4"/>
    <path className="fj-signature" pathLength="1" d="M100 243q17-61 22-35t-7 29q26-32 23-10t14-5q2 14 18 5l28-5" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round"/>
    <g className="fj-paid"><circle cx="266" cy="253" r="44" fill="#387055" stroke={mint} strokeWidth="4"/><path d="m247 252 13 13 26-29" fill="none" stroke={paper} strokeWidth="5"/></g>
  </g>;
}

function Repairs() {
  return <g>
    <rect x="48" y="95" width="293" height="153" rx="18" fill="#809b88"/>
    <rect x="42" y="85" width="293" height="153" rx="18" fill={paper}/>
    <circle cx="119" cy="160" r="56" fill="#37594b"/>
    <g className="fj-fan">{[0,90,180,270].map(angle => <path key={angle} transform={`rotate(${angle} 119 160)`} d="M119 160q-35-19-24-37 19-15 30 26z" fill={mint}/>)}</g>
    <circle cx="119" cy="160" r="8" fill={gold}/>
    {[130,146,162,178].map(y=><path key={y} d={`M201 ${y}h105`} stroke="#809887" strokeWidth="6" strokeLinecap="round"/>)}
    <g className="fj-wrench"><path d="M267 195q-22-4-26 16-4 12 5 20l-47 47q-9 10 0 18t18-2l46-52q27 2 29-25l-17 10-13-9z" fill={gold} stroke="#644d34" strokeWidth="3"/></g>
  </g>;
}

function Warnings() {
  return <g>
    <rect x="66" y="74" width="248" height="234" rx="13" fill={paper}/>
    <path d="M66 88q0-14 14-14h220q14 0 14 14v39H66z" fill="#a96142"/>
    {[101,278].map(x=><rect key={x} x={x} y="57" width="10" height="36" rx="5" fill={mint}/>)}
    {Array.from({length:15},(_,i)=><rect key={i} x={87+i%5*44} y={149+Math.floor(i/5)*44} width="28" height="26" rx="5" fill={i===8?gold:'#d5ddc8'}/>)}
    <g className="fj-bell"><circle cx="295" cy="253" r="45" fill="#47684e"/><path d="M272 263q8-9 8-24 1-17 15-17t15 17q0 15 8 24z" fill={gold}/><circle cx="295" cy="269" r="5" fill={gold}/></g>
  </g>;
}

function Assistant() {
  const nodes = [[82,90],[288,102],[94,270],[302,266]];
  return <g>{nodes.map(([x,y],i)=><g key={x}><path className="fj-signal" style={{animationDelay:i*-.35+'s'}} d={`M190 183 L${x} ${y}`} stroke={mint} strokeWidth="2" fill="none"/>
    <rect x={x-27} y={y-21} width="54" height="42" rx="8" fill="#537561"/><text x={x} y={y+5} textAnchor="middle" fill={paper} fontSize="16">{[103,204,205,301][i]}</text></g>)}
    <rect x="139" y="139" width="102" height="88" rx="26" fill={paper}/><rect x="151" y="157" width="78" height="43" rx="17" fill={ink}/>
    {[171,189,207].map((x,i)=><circle key={x} className="fj-thinking" style={{animationDelay:i*.18+'s'}} cx={x} cy="178" r="5" fill={mint}/>)}
  </g>;
}

const illustrations = [Applications, null, RentAndLeases, Repairs, Warnings, Assistant];
export function JourneyScene({ index, visible }: SceneProps & {index:number}) {
  const Illustration = illustrations[index];
  if (!Illustration) return <RoomoraBuilding active={index} visible={visible}/>;
  return <svg className={'roomora-model fj-illustration'+(visible?'':' model-sleep')} viewBox="0 0 390 360" aria-hidden="true">
    <ellipse cx="194" cy="323" rx="118" ry="12" fill="#09251d" opacity=".45"/>
    <Illustration/>
  </svg>;
}
