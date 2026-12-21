'use strict';
// One local depth cascade for moving silhouettes. The animated skeleton and
// wheel transforms are shared with the colour pass. Static sunlight is cached.
let casterProgram, casterUniforms, casterBuffer, casterSize;
function prepareKarts() {
    const g=gl;
    casterSize=min(2048,g.getParameter(g.MAX_TEXTURE_SIZE));
    casterProgram=g.createProgram();
    for (const [type,code] of [
        [g.VERTEX_SHADER,vertex.replace('#version 300 es','#version 300 es\n#define CAST_KART')],
        [g.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;void main(){}']
    ]) {
        const shader=g.createShader(type);
        g.shaderSource(shader,code);
        g.compileShader(shader);
        if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
        g.attachShader(casterProgram,shader);
    }
    g.linkProgram(casterProgram);
    if(!g.getProgramParameter(casterProgram,g.LINK_STATUS))throw Error(g.getProgramInfoLog(casterProgram));
    casterUniforms={};
    for(const name of [...Object.keys(uni),'lightSlope'])
        casterUniforms[name]=g.getUniformLocation(casterProgram,name);
    g.activeTexture(g.TEXTURE4);
    const tex=g.createTexture(), target=g.TEXTURE_2D;
    g.bindTexture(target,tex);
    g.texStorage2D(target,1,g.DEPTH_COMPONENT16,casterSize,casterSize);
    g.texParameteri(target,g.TEXTURE_MIN_FILTER,g.LINEAR);
    g.texParameteri(target,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(target,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
    g.texParameteri(target,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
    g.texParameteri(target,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
    g.texParameteri(target,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
    casterBuffer=g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER,casterBuffer);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,target,tex,0);
    g.drawBuffers([g.NONE]);
    g.readBuffer(g.NONE);
    if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)casterBuffer=null;
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    g.activeTexture(g.TEXTURE0);
    g.uniform1i(uni.kartDepth,4);
}

function castKarts(sun,p,W,H,show,win) {
    const active=casterBuffer && show!==2 && clockMode!==3 && (graphics>0 || show) && (quality>.64 || show);
    if(!active){
        gl.uniform4f(uni.cascade,0,0,0,0);
        return;
    }
    const size=show||graphics===2?casterSize:min(768,casterSize);
    const width=show?7:graphics===2?19:10;
    const texel=width/size;
    const x=Math.round(p.x/texel)*texel,z=Math.round(p.z/texel)*texel;
    const sceneUniforms=uni;
    gl.bindFramebuffer(gl.FRAMEBUFFER,casterBuffer);
    gl.viewport(0,0,size,size);
    gl.useProgram(casterProgram);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0,0,size,size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
    uni=casterUniforms;
    gl.uniform4f(uni.cascade,x,z,1/width,size/casterSize);
    gl.uniform2f(uni.lightSlope,sun[0]/sun[1],sun[2]/sun[1]);
    drawField(p,0,show,win,null,width*.76+1);
    uni=sceneUniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,W,H);
    gl.useProgram(program);
    gl.uniform4f(uni.cascade,x,z,1/width,size/casterSize);
}
