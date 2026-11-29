// Orthographic projection: x runs along the facade, y towards the back, z upwards.
function point(x: number, y: number, z: number) {
  return [65 + x + y * .66, 370 + x * .16 - y * .4 - z];
}
function Box({ x, y, z, w, d, h, colors }: {
  x: number; y: number; z: number; w: number; d: number; h: number; colors: string[];
}) {
  const a = point(x,y,z+h), b = point(x+w,y,z+h), c = point(x+w,y+d,z+h), e = point(x+w,y,z);
  return <g strokeLinejoin="round">
    <polygon points={[a,b,e,point(x,y,z)].join(' ')} fill={colors[0]} />
    <polygon points={[b,c,point(x+w,y+d,z),e].join(' ')} fill={colors[1]} />
    <polygon points={[a,b,c,point(x,y+d,z+h)].join(' ')} fill={colors[2]} />
  </g>;
}
const stone = ['#e8d8af','#ad9b77','#fff0cd'];
const trim = ['#466454','#294a42','#8ca38a'];
function Person({ coat, walking = false, waving = false }: {coat: string; walking?: boolean; waving?: boolean}) {
  return <g className={walking ? 'roomora-walker' : ''}>
    <ellipse rx="9" ry="2.4" fill="#18382c" opacity=".28"/>
    <g stroke="#283e3b" strokeWidth="3" strokeLinecap="round"><path className="stride-a" d="M-2 -11 L-3 0"/><path className="stride-b" d="M2 -11 L4 0"/></g>
    <rect x="-5" y="-23" width="10" height="14" rx="4" fill={coat}/>
    <g fill="none" stroke={coat} strokeWidth="3.3" strokeLinecap="round">
      <path className="arm-back" d="M-3 -20l-2 6-2 3"/>
      <path className={waving ? 'arm-wave' : 'arm-front'} d={waving ? 'M3 -20l5 -3 2 -6' : 'M3 -20l3 5 2 3'}/>
    </g>
    <circle cy="-27" r="4.6" fill="#c99369"/><path d="M-4.8 -27q-1-9 8-5l2 4-5-1z" fill="#453d32"/>
  </g>;
}
export default function RoomoraBuilding({ active, visible }: {active: number; visible: boolean}) {
  return <svg className={'roomora-model' + (visible ? '' : ' model-sleep')} viewBox="0 0 480 475" aria-hidden="true">
    <Box x={-26} y={-44} z={-10} w={330} d={168} h={10} colors={trim}/>
    <Box x={-26} y={-44} z={0} w={330} d={168} h={4} colors={stone}/>
    <Box x={0} y={0} z={4} w={252} d={103} h={256} colors={stone}/>
    {[0,1,2].map(floor => <g key={floor}>
      {[18,96,174].map((x,col) => <g key={x} transform={`translate(${point(x,0,19+floor*77)}) matrix(1 .16 0 1 0 0)`}>
        <rect y="-56" width="61" height="56" fill="#314e46"/>
        <rect x="3" y="-53" width="55" height="50" fill={floor*3+col === active ? '#ffe3a0' : ['#c3c6a3','#e2c394','#9bb6a3'][(floor+col)%3]}/>
        <path d="M3 -53h14L8 -26H3z" fill="#f9ebc9" opacity=".7"/>
        <g transform="translate(35,-3)"><g className={col === 1 ? undefined : "roomora-resident"} style={{animationDelay:`-${floor*3+col}s`}}><Person walking={col !== 1} waving={col === 1} coat={col===1?'#a95e46':'#607d69'}/></g></g>
        <path d="M30 -54v52" stroke="#3b574a" strokeWidth="3"/>
      </g>)}
      {[17,52,84].map(y=><g key={y} transform={`translate(${point(252,y,23+floor*77)}) matrix(.66 -.4 0 1 0 0)`}><rect y="-48" width="18" height="48" fill="#48625a"/><rect x="2" y="-46" width="14" height="41" fill="#a4b099"/></g>)}
      <Box x={-4} y={-7} z={9+floor*77} w={261} d={8} h={5} colors={trim}/>
    </g>)}
    <Box x={-5} y={-6} z={260} w={262} d={114} h={9} colors={trim}/>
    <Box x={20} y={47} z={269} w={65} d={40} h={20} colors={stone}/>
    <Box x={132} y={50} z={269} w={74} d={33} h={4} colors={['#355960','#2d4342','#58777b']}/>
    <g transform={`translate(${point(12,0,240)}) matrix(1 .16 0 1 0 0)`}><text fill="#284536" fontSize="18" fontWeight="800" letterSpacing="4">ROOMORA</text></g>
    {[0,1].map(i=><g key={i} transform={`translate(${point(5+i*23,-17-i*15,4)})`}><g className={'roomora-stroll stroll-'+i}><g transform="scale(1.22)"><Person walking coat={i?'#c27853':'#7590a2'}/></g></g></g>)}
    {[0,1].map(i=><g key={i} transform={`translate(${point(280,10+i*60,4)})`}><path d="M0 0v-31" stroke="#806646" strokeWidth="5"/><ellipse cy="-39" rx="15" ry="24" fill="#496e53"/><ellipse cx="-5" cy="-44" rx="10" ry="17" fill="#729269"/></g>)}
  </svg>;
}
