'use strict';

function label(id, value) { const e = $(id), str = String(value); if (e.textContent !== str)
    e.textContent = str; }

function mini() {
    const pixel=(x,y)=>[240+(x-1021)*.273,122+(y-556)*.273];
    const pt = p => {
        const [x,y]=planPoint(p);
        return pixel(stripe[0]+x/drawingScale,stripe[1]+y/drawingScale);
    };
    if (!miniBase) {
        miniBase = document.createElement('canvas');
        miniBase.width = 480;
        miniBase.height = 244;
        let g = miniBase.getContext('2d');
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(...pixel(1566,524));
        for(const point of servicePlan.slice(1))
            g.lineTo(...pixel(...point));
        g.strokeStyle='#adb4bb';
        g.lineWidth=3;
        g.stroke();
        g.beginPath();
        for (let p of road)
            g.lineTo(...pt(p));
        g.closePath();
        g.strokeStyle = '#05080dd9';
        g.lineWidth = 12;
        g.stroke();
        g.strokeStyle = '#ffffffcc';
        g.lineWidth = 6;
        g.stroke();
        const [x,y]=pt(road[0]);
        g.save();
        g.translate(x,y);g.rotate(-angleMap);
        for(let i=0;i<2;i++)for(let j=0;j<4;j++){
            g.fillStyle=(i+j)%2?'#fff':'#08090b';
            g.fillRect(i*4-4,j*4-8,4,4);
        }
        g.restore();
    }
    let g = $('map').getContext('2d');
    g.clearRect(0, 0, 480, 244);
    g.drawImage(miniBase, 0, 0);
    for (let i = cars.length - 1; i >= 0; i--) {
        let c = cars[i];
        if (c.expired) continue;
        let [x, y] = pt(c);
        g.beginPath();
        g.arc(x, y, i ? 7 : 10, 0, 2 * PI);
        g.fillStyle = i ? '#fff' : '#ffcb24';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = '#121318';
        g.stroke();
    }
}

function toggleData() {
    const display=$('telemetry');
    display.hidden=!display.hidden;
    $('dataButton').setAttribute('aria-pressed',String(!display.hidden));
    if(!display.hidden) showLoads(cars[0]);
}

function adjustBias(delta) {
    const percentage=clamp(Math.round(playerBias*100)+delta,50,70);
    playerBias=percentage/100;
    notice('Front brake bias  ·  '+percentage+'%',1.3);
    label('biasValue',percentage+'%');
}

function showLoads(c) {
    for (let i=0;i<4;i++) {
        const w=c.wheels[i], id='load'+i;
        label(id,w.gap>.0001?'LIFT':Math.round(w.load));
        const cell=$(id).parentElement;
        cell.classList.toggle('lift',w.gap>.0001);
        cell.classList.toggle('limit',w.usage>.94 && w.load>50);
        cell.lastElementChild.style.transform='scaleX('+min(1,w.load/1050)+')';
    }
    label('latG',(c.ay/kart.gravity).toFixed(2)+'g');
    label('longG',(c.ax/kart.gravity).toFixed(2)+'g');
    label('biasValue',Math.round(playerBias*100)+'%');
}

function hud() {
    let p = cars[0], a = order(), r = a.indexOf(p) + 1;
    if (!$('telemetry').hidden) showLoads(p);
    const station=((p.s%L)+L)%L;
    let next=turns.findIndex(t=>t>station);
    if(next===-1)next=0;
    const distance=Math.round((turns[next]-station+L)%L);
    const turn=at(turns[next]).k>0?'RIGHT':'LEFT';
    label('corner','T'+(next+1)+'  '+turn+'   ·   '+distance+' m');
    label('rank', r);
    label('lap', min(laps, max(1, p.lap)) + ' / ' + laps);
    label('timer', fmt(p.lap ? elapsed - p.start : 0));
    label('count', count > 0 ? min(3, Math.ceil(count)) : elapsed < .83 ? 'GO!' : '');
    label('shiftBar', elapsed - p.shiftTime < .5 ? (p.shiftDir === 1 ? '▲ UPSHIFT' : '▼ DOWNSHIFT') : '');
    if ($('feet').hidden !== (camMode !== 4))
        $('feet').hidden = camMode !== 4;
    if (camMode === 4) {
        $('throttle').style.transform = 'scaleX(' + p.rightPedal + ')';
        $('stopPedal').style.transform = 'scaleX(' + p.leftPedal + ')';
    }
    label('speed', Math.round(abs(p.u) * 3.6));
    label('gear', p.u < -.1 ? 'R' : p.gear);
    $('revs').firstChild.style.transform = 'scaleX(' + min(1, p.rpm / 11000) + ')';
    label('assist', p.help > .1 ? 'BRAKE ASSIST' : (assisted ? 'ASSIST ON' : 'ASSIST OFF') + '   ·   ' + Math.round(p.rpm) + ' RPM');
    let wrong = cos(p.h - at(p.s).h) < -.25;
    label('message', wrong ? 'Wrong way · R to reset' : p.off ? 'Off track' : msgTimer > elapsed ? msg : count > 0 ? (matchMedia('(pointer:coarse)').matches ? 'Hold GAS to accelerate' : 'Hold W or ↑ to accelerate') : '');
    if (p.lap > lapFlash) {
        lapFlash = p.lap;
        if (p.lap > 1) {
            let t = p.times.at(-1);
            notice('Lap ' + (p.lap - 1) + '  ·  ' + fmt(t), 3);
            if (t < high) {
                high = t;
                try {
                    localStorage.kari15Best = t;
                }
                catch { }
            }
        }
    }
    if (elapsed >= drawBoard) {
        drawBoard = elapsed + .15;
        let rows = a.filter((c, i) => a.length > 1 && (i < 2 || abs(i - r + 1) < 2)).map(c => '<div class="' + (!c.i ? 'you' : '') + '">' + (a.indexOf(c) + 1) + '<i style="background:#' + liveries[c.i].toString(16).padStart(6, '0') + '"></i>' + names[c.i] + '<span>' + (c.finished ? 'FIN' : !c.i ? '#27' : Math.round(abs(c.s - p.s)) + ' m') + '</span></div>').join('');
        if (rows !== boardText) {
            $('board').innerHTML = rows;
            boardText = rows;
        }
        mini();
    }
}

// The preview, race map and barriers all use the same arc-length samples.
function circuitPreview() {
    const labels=[[453,710],[545,780],[197,760],[256,554],[315,699],[622,530],
        [677,561],[811,480],[1303,377],[1559,443],[1483,304],[1707,338],
        [1863,752],[1392,737],[1666,598]];
    const path=road.filter((_,i)=>i%2===0).map(p=>{
        const [u,v]=planPoint(p);
        return Math.round(stripe[0]+u/drawingScale)+','+Math.round(stripe[1]+v/drawingScale);
    }).join(' ');
    return '<small>2.30 KM　 /　 15 TURNS　 /　 '+trackWidth+' M WIDE</small><h2>Kari Motor Speedway</h2>'+
     '<svg class="course" role="img" aria-label="15-turn circuit with start direction to the left" viewBox="125 218 1805 690">'+
     '<polyline points="'+servicePlan.join(' ')+'" stroke="#7a8089" stroke-width="9"/>'+
     '<polygon points="'+path+'" stroke="#f8f8fc" stroke-width="23"/>'+
     '<path d="M1038 576L1050 641" stroke="#ffcf24" stroke-width="17"/>'+
     '<path d="M960 570l46 -27 6 39z" fill="#ffcf24" stroke="none"/>'+
     '<g stroke="none" font-weight="bold" font-size="43" text-anchor="middle" fill="#fff">'+
     labels.map(([x,y],i)=>'<text x="'+x+'" y="'+(y+15)+'">'+(i+1)+'</text>').join('')+
     '<text x="1096" y="559" fill="#ffcf24">START</text>'+
     '<g font-size="35" fill="#bfc4cd"><text x="1550" y="600">PIT IN</text><text x="437" y="857">PIT OUT</text></g></g></svg>'+
     '<p>Head left from the timing stripe. Brake before turn 1, then set up for the right at turn 2. The grey pit lane is closed during sprint races.</p>'+
     '<button class="primary" onclick="closePanel()">BACK TO GRID</button>';
}
