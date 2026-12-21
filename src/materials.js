'use strict';
const tiles = {};

function textures() {
    let can = document.createElement('canvas');
    can.width = can.height = 2048;
    let g = can.getContext('2d');
    function tile(id, x, y, w, h) { tiles[id] = [[x + 2, y + h - 2], [x + w - 2, y + h - 2], [x + w - 2, y + 2], [x + 2, y + 2]].map(p => p.map(a => a / 2048)); }
    function board(id, y, msg, bg, fg, font = 'italic 900 103px Arial') {
        tile(id, 0, y, 1024, 144);
        g.fillStyle = bg;
        g.fillRect(0, y, 1024, 144);
        g.fillStyle = fg;
        g.textAlign = 'center';
        g.font = font;
        g.fillText(msg, 512, y + 109, 820);
        for (let x of [0, 916])
            for (let i = 0; i < 3; i++)
                for (let j = 0; j < 4; j++)
                    if ((i + j) % 2 === 0)
                        g.fillRect(x + 36 * i, y + 36 * j, 36, 36);
    }
    const sponsors = [
        ['rolon', 'ROLON', '#bd1823', '#fff5e9'], ['yellow', 'L.G. SPORTS', '#f6bc1a', '#a83317'],
        ['blue', 'KARI', '#204783', '#fff'], ['kari', 'KARI MOTOR SPEEDWAY', '#252639', '#fff']
    ];
    sponsors.forEach(([id, label, bg, fg], index) => {
        const x = index % 2 * 490, y = 1844 + Math.floor(index / 2) * 98;
        tile(id, x, y, 490, 94);
        g.fillStyle = bg;
        g.fillRect(x, y, 490, 94);
        g.fillStyle = fg;
        g.textAlign = 'center';
        g.font = 'italic 1000 76px Arial';
        g.fillText(label, x + 245, y + 74, 400);
        g.fillRect(x + 14, y + 10, 8, 74);
        g.fillRect(x + 468, y + 10, 8, 74);
    });
    board('g', 0, 'G K D C', '#222448', '#fff');
    board('team', 144, 'RUSTEZE', '#cc1724', '#fff');
    board('day', 288, 'TRACK DAY', '#fafafa', '#252550');
    board('race', 432, 'KARTING', '#ffc632', '#15171d');
    board('tower', 576, 'RACE CONTROL', '#ac1832', '#fff', 'italic 900 86px Arial');
    for (let j = 0; j < gridSize; j++) {
        let x = j % 7 * 144, y = 734 + floor(j / 7) * 110;
        tile('n' + j, x, y, 144, 110);
        g.fillStyle = '#ffca19';
        g.fillRect(x, y, 144, 110);
        g.fillStyle = '#12141a';
        g.font = 'italic 900 94px Arial';
        g.fillText(nums[j], x + 69, y + 89, 130);
    }
    for (let j = 0; j < 3; j++) {
        let x = j * 200, y = 1070;
        tile('d' + j, x, y, 200, 234);
        g.fillStyle = 'white';
        g.fillRect(x, y, 200, 234);
        g.fillStyle = 'black';
        g.font = 'bold 108px Arial';
        g.fillText([100, 75, 50][j], x + 100, y + 154, 180);
    }
    tile('arrow', 620, 1070, 300, 234);
    g.fillStyle = '#151419';
    g.fillRect(620, 1070, 300, 234);
    g.fillStyle = '#ffce23';
    for (let x of [640, 769]) {
        g.beginPath();
        g.moveTo(x, 1082);
        for (let p of [[64, 0], [130, 105], [64, 210], [0, 210], [70, 105]])
            g.lineTo(x + p[0], 1082 + p[1]);
        g.fill();
    }
    tile('fence', 0, 1320, 512, 408);
    g.strokeStyle = '#575459';
    g.lineWidth = 2.7;
    g.save();
    g.beginPath();
    g.rect(0, 1320, 512, 512);
    g.clip();
    for (let k = -512; k < 1024; k += 35) {
        g.beginPath();
        g.moveTo(k, 1320);
        g.lineTo(k + 512, 1832);
        g.moveTo(k, 1320);
        g.lineTo(k - 512, 1832);
        g.stroke();
    }
    g.restore();
    // Four species rendered into the atlas from branches, twigs and leaf clusters.
    for (let k = 0; k < 4; k++) {
        const x = 1024 + 512 * (k % 2), y = 1024 * floor(k / 2);
        tile('tree' + k, x, y, 512, 1024);
        g.save();
        g.beginPath();
        g.rect(x + 3, y + 4, 506, 1018);
        g.clip();
        g.translate(x + 256, y + 1020);
        function branch(x, y, u, v, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); }
        g.lineCap = 'round';
        if (k === 2) {
            palmCrown(g, branch);
            g.restore();
            continue;
        }
        const pine = k === 0 || k === 2, lean = (k - 1.5) * 14;
        let crowns = [];
        for (let i = 0; i < 31; i++) {
            let t = i / 31, dx = t * lean + sin(t * 9) * 3, dy = -t * 835;
            branch(dx, dy, (t + .033) * lean + sin((t + .033) * 9) * 3, dy - 28, 29 - 23 * t, '#493c32');
            branch(dx + 8 - 6 * t, dy, dx + 8 - 6 * t, dy - 27, 5 - 3 * t, '#77604a');
        }
        for (let i = 0; i < 88; i++) {
            let a = i * 2.4, r = sqrt(rnd()), h = rnd(), span = pine ? (1. - .71 * h) : sqrt(1. - (h * 2. - 1.) ** 2);
            let u = cos(a) * r * 183 * span + lean * h, v = -(pine ? 224 : 289) - h * (pine ? 673 : 599);
            let z = sin(a) * r, yy = v + 66 + rnd() * 107, px = -yy * lean / 860;
            branch(px, yy, u * .54, yy - 26, 7.5 - 4 * h, '#40362c');
            branch(u * .54, yy - 26, u, v, 4, '#463d2e');
            for (let j = 0; j < 4; j++) {
                let b = rnd() * 6.28, dx = u + cos(b) * 38, dy = v + sin(b) * 46;
                branch(u, v, dx, dy, 2.8, '#4d453b');
                crowns.push([dx, dy, z + rnd() * .27, h]);
            }
        }
        crowns.sort((a, b) => a[2] - b[2]);
        let colors = Array.from({ length: 40 }, (_, i) => 'hsl(' + (k === 2 ? 86 : k === 3 ? 71 : 78) + ',' + (21 + k * 2) + '%,' + (8 + i * .96) + '%)');
        for (let [u, v, z, h] of crowns) {
            let r = 26 + rnd() * 33, light = rnd() * 5 + 9 + 6 * h + 6 * z + u * .022;
            for (let j = 0; j < 82; j++) {
                let a = rnd() * 6.283, d = sqrt(rnd()), dx = cos(a) * d, dy = sin(a) * d;
                let value = light + dx * 5 - dy * 8 + rnd() * 7 + (j > 68 ? 3 : 0);
                g.fillStyle = colors[clamp(floor(value), 0, 39)];
                let w = 4 + rnd() * 7;
                g.fillRect(u + r * dx, v + dy * r * (pine ? 1.26 : .93), w, w * .76);
            }
        }
        g.restore();
    }
    function tex(i, s) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); let ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext)
        gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    // Bridge fascia and feather flags fill the unused central atlas strip.
    tile('bridge',0,1740,1024,88);
    const cloth=g.createLinearGradient(0,1740,1024,1740);
    for(const [t,c] of [[0,'#272347'],[.25,'#484081'],[.39,'#f2f2f2'],[.61,'#f2f2f2'],[.75,'#484081'],[1,'#292349']])
        cloth.addColorStop(t,c);
    g.fillStyle=cloth;
    g.fillRect(0,1740,1024,88);
    g.fillStyle='#242446';g.textAlign='center';g.font='italic 900 34px Arial';
    g.fillText('TRACK',512,1778);g.fillText('DAY',512,1810);
    for(const x of [325,642])
        for(let row=0;row<4;row++)
            for(let col=0;col<5;col++){
                g.fillStyle=(row+col)%2?'#373568':'#eeecfc';
                g.fillRect(x+col*12-row*2,1760+row*12,12,12);
            }
    tile('pennant',590,1328,112,396);
    g.save();
    g.translate(590,1724);g.rotate(-PI/2);
    g.fillStyle='#163879';g.fillRect(0,0,396,112);
    g.fillStyle='#fffcf9';g.font='italic 900 65px Arial';g.fillText('KARI',206,73);
    g.fillStyle='#db2e3e';g.fillRect(0,100,396,8);
    g.restore();
    // Keep the undergrowth and individual palm leaves in spare space on
    // the same sheet. Geometry and depth passes sample identical cutouts.
    const savedSeed=seed;
    seed=100331;
    function spray(key,y,h,paint){
        tile(key,720,y,296,h);
        g.save();
        g.translate(720,y);
        g.beginPath();g.rect(3,3,290,h-6);g.clip();
        paint();
        g.restore();
    }
    function blade(x,y,ex,ey,bend,width,color){
        g.beginPath();g.moveTo(x,y);
        g.quadraticCurveTo((x+ex)*.5+bend-width,(y+ey)*.5,ex,ey);
        g.quadraticCurveTo((x+ex)*.5+bend+width,(y+ey)*.5,x,y);
        g.fillStyle=color;g.fill();
    }
    spray('leaf',1322,128,()=>{
        for(let i=0;i<84;i++){
            const t=i/84, x=4+256*t, size=Math.pow(sin(t*PI),.6);
            for(const side of [-1,1]){
                const tone=22+22*rnd()+t*9+side*4;
                blade(x,64,x+32+16*size,64+side*size*(42+17*rnd()),-6,3+rnd()*3,
                    'hsl('+(73+22*rnd())+',45%,'+tone+'%)');
            }
        }
        blade(0,63,292,64,0,1,'#bbc064');
        g.fillStyle='#9d9a4d';g.fillRect(0,62,289,4);
    });
    spray('brush',1456,161,()=>{
        for(let b=0;b<64;b++){
            const x=30+rnd()*235,y=42+rnd()*92+.0014*(x-148)**2;
            g.beginPath();g.moveTo(148,160);g.lineTo(x,y);
            g.strokeStyle='#514529';g.lineWidth=2;g.stroke();
            const shade=13+8*rnd()+b*.14;
            for(let j=0;j<80;j++){
                const a=6.28*rnd(),r=30*sqrt(rnd()), v=r*sin(a), u=r*cos(a);
                g.fillStyle='hsl('+(74+rnd()*33)+',35%,'+(shade-.38*v+rnd()*12)+'%)';
                g.beginPath();g.ellipse(x+u,y+v,3+rnd()*6,2+rnd()*2,a,0,PI*2);g.fill();
            }
        }
    });
    spray('meadow',1624,105,()=>{
        for(let i=0;i<590;i++){
            const x=22+rnd()*252, h=(16+rnd()**2*80)*(.65+.35*sin(x*.032));
            const flow=sin(x*.05)*14+24*rnd()-6;
            blade(x,106,x+flow,100-h,-flow*.45,1.6+2*rnd(),
                'hsl('+(48+rnd()*35)+',36%,'+(19+rnd()*39)+'%)');
            if(h>51 && i%3===0)
                blade(x+flow,102-h,x+flow+5,90-h,1,2,'#ead098');
        }
    });
    seed=savedSeed;
    tex(0, can);
    // Periodic noise channels for fine aggregate, broad cloud banks and pavement wear.
    can.width = can.height = 512;
    const pixels = g.createImageData(512, 512), p = pixels.data;
    function field(n) {
        const a = new Float32Array(n * n), b = new Float32Array(512 * 512);
        for (let i = 0; i < a.length; i++)
            a[i] = rnd();
        for (let j = 0; j < 512; j++) {
            let y = j * n / 512, lo = floor(y) * n, hi = (floor(y) + 1) % n * n, v = y % 1;
            v = v * v * (3 - 2 * v);
            for (let i = 0; i < 512; i++) {
                let x = i * n / 512, l = floor(x), r = (l + 1) % n, t = x % 1;
                t = t * t * (3 - 2 * t);
                b[j * 512 + i] = mix(mix(a[lo + l], a[lo + r], t), mix(a[hi + l], a[hi + r], t), v);
            }
        }
        return b;
    }
    let a = field(8), b = field(16), c = field(32), d = field(64), e = field(128);
    for (let j = 0; j < a.length; j++) {
        p[j * 4] = rnd() * 255;
        p[j * 4 + 1] = 255 * (a[j] * .475 + b[j] * .281 + c[j] * .14 + d[j] * .073 + e[j] * .031);
        p[j * 4 + 2] = 255 * (c[j] * .38 + d[j] * .33 + e[j] * .29);
        p[j * 4 + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    // Fine hairline repairs in a separate alpha mask.
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
        let x = 45 + rnd() * 410, y = 45 + rnd() * 410, a = rnd() * 6.28;
        for (let j = 0; j < 22; j++) {
            let nx = x + cos(a) * 5, ny = y + sin(a) * 5;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(nx, ny);
            g.strokeStyle = 'rgba(0,0,0,.52)';
            g.lineWidth = .32 + rnd() * .77;
            g.stroke();
            x = nx;
            y = ny;
            a += rnd() * 1.7 - .85;
        }
    }
    tex(1, can);
}

function sign(a, b, h, key, kind = 1) { quad(a, b, add(b, [0, h, 0]), add(a, [0, h, 0]), 0xffffff, kind, tiles[key], [0, 1, 0]); }
// Each frond has an arched spine, pendent leaflets and a lighter sunlit edge.
// Painted once into a transparent atlas tile shared by all coconut groves.

function palmCrown(g, branch) {
    let x = 0, y = 0;
    for (let j = 0; j < 52; j++) {
        const u = x + .55 + 1.22 * cos(j * .068), v = y - 15;
        branch(x, y, u, v, 18 - j * .161, '#574637');
        branch(x + 5, y, u + 5, v, 4, '#93806a');
        branch(x - 6, y, u + 6, y + 1, 2, '#342a22');
        x = u;
        y = v;
    }
    for (let k = 0; k < 23; k++) {
        const a = k * 2.4, span = cos(a) * (158 + 68 * rnd()), lift = 100 + rnd() * 206, drop = lift - .6 * lift * sin(a) + 66 * rnd();
        let prevX = x, prevY = y;
        for (let j = 1; j <= 46; j++) {
            let t = j / 46, px = x + span * t, py = y - lift * t + drop * t * t;
            let size = sin(t * PI) ** .65 * (23 + 23 * rnd());
            let lum = 14 + 6 * sin(a) + rnd() * 12;
            branch(prevX, prevY, px, py, 4 - 3 * t, '#514f24');
            for (let side of [-1, 1]) {
                let hue = 'hsl(' + (72 + rnd() * 19) + ',39%,' + (lum + 4 * side) + '%)';
                branch(px, py, px + side * size * .48 + span * .041, py + size, 2.5 + 1.7 * rnd(), hue);
            }
            prevX = px;
            prevY = py;
        }
    }
}

// Single-channel wear mask in track coordinates. The same approach and exit
// arcs remain attached to their corner, including at oblique viewing angles.
function roadWear() {
    const width=256, height=min(8192,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const marks=new Uint8Array(width*height);
    const dx=width/(2*half), dz=height/L;
    const oldSeed=seed;
    seed=912856;
    function lay(s,offset,size,value){
        const row=((Math.round(s*dz)%height)+height)%height;
        const center=(offset+half)*dx;
        for(let x=max(0,floor(center-size));x<=min(width-1,center+size);x++){
            const falloff=1-abs(center-x)/size;
            if(falloff>0){
                const index=row*width+x;
                marks[index]=min(243,marks[index]+value*falloff*(.66+.5*rnd()));
            }
        }
    }
    for(const apex of turns) {
        const k=at(apex).k, strength=min(1,abs(k)*28);
        if(strength<.24)continue;
        for(let run=0;run<10;run++) {
            const side=Math.sign(k),entry=36+rnd()*36,exit=25+rnd()*24;
            const width=run<7?5:2.3;
            const start=2.55+rnd(),tip=2.5+1.6*rnd(), skew=rnd()*6-3;
            const end=run<7?exit:-rnd()*18;
            for(let i=-floor(entry*dz); i<end*dz;i++) {
                const d=i/dz,u=d<0?-d/entry:d/exit;
                const a=.5+.5*cos(PI*u);
                const lane=side*mix(-start,tip,a);
                const intensity=(run<7?15:72)*strength*sqrt(a)*(1-.6*max(0,d/exit));
                for(const track of [-.63,.63])
                    lay(apex+d+skew,lane+track,width,intensity);
            }
        }
    }
    for(let row=0;row<gridSize;row++){
        const {s:start, d:lane}=gridSlot(row);
        for(const side of [-1,1]){
            const length=1+rnd()*3.3;
            for(let i=-2;i<length*dz;i++)
                lay(start+i/dz,lane+side*.635+.02*i,2.35,99*(1-max(0,i/dz)/length));
        }
    }
    seed=oldSeed;
    const t=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(t,gl.createTexture());
    gl.texImage2D(t,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,marks);
    gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(t);
    gl.uniform1i(uni.wearMap,5);
    gl.activeTexture(gl.TEXTURE0);
}
