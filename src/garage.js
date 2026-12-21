'use strict';
let showAngle = 2.38, showDrag = null, roomFrame = 0, celebrating = false, winSerial = 0;

function showroom() {
    if (state !== 'menu')
        return;
    if (!ready) {
        initGL($('game'));
        ready = true;
    }
    grid(0);
    // Pose the static kart in the open ahead of the timing gantry.
    const c=cars[0];
    c.s=27;
    [c.x,c.z]=pos(c.s,c.d);
    c.h=at(c.s).h;
    resetMotion(c);
    eyeYaw = cars[0].h;
    render(.016, 0, false, 1);
}

function refreshRoom() {
    if (!roomFrame && state === 'menu')
        roomFrame = requestAnimationFrame(() => {
            roomFrame = 0;
            if (state !== 'menu')
                return;
            if (!ready) {
                try {
                    initGL($('game'));
                    ready = true;
                    grid(0);
                    eyeYaw = cars[0].h;
                }
                catch (error) {
                    console.warn(error.message);
                    return;
                }
            }
            const orbit = $('menu').classList.contains('showKart');
            render(.016, 0, false, orbit ? 1 : 2);
            $('menu').classList.add('trackReady');
        });
}
$('backdrop').onpointerdown = e => {
    if (!$('menu').classList.contains('showKart'))
        return;
    showDrag = [e.clientX, showAngle, e.pointerId];
    $('backdrop').setPointerCapture(e.pointerId);
};
$('backdrop').onpointermove = e => {
    if (!showDrag || showDrag[2] !== e.pointerId)
        return;
    showAngle = showDrag[1] + (e.clientX - showDrag[0]) * 5.6 / innerWidth;
    refreshRoom();
};
$('backdrop').onlostpointercapture = $('backdrop').onpointerup = $('backdrop').onpointercancel = () => { showDrag = null; };
window.addEventListener('resize', refreshRoom);
