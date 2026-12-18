import { constellation, dust } from './ribbons';
import { screen, shaderProgram } from './shader';
import { circle } from './triangle';

// Three stationary folds, sampled only when the backing size changes.
const pearl = `#version 300 es
precision highp float;
layout(location=0) in vec4 seed;
uniform vec4 viewport;
uniform vec3 channel;
out vec3 radiance;
const float tau=6.283185307;
void main(){
  float a=seed.x*tau;
  float t=seed.y*tau;
  float side=cos(t+.061*sin(t*15.));
  float phi=seed.w*tau;
  float scatter=.001+.40*pow(seed.z,8.);
  float shift=dot(channel,vec3(0.,2.094395,4.18879));
  float r=.68+.18*sin(2.*a+shift+.68*side)+.07*cos(3.*a+shift+side)
    +.24*side+.028*cos(5.*a+shift+1.5*side);
  vec2 pos=viewport.z*(vec2(sin(a),cos(a))*r+scatter*vec2(cos(phi),sin(phi)));
  gl_Position=vec4(pos*viewport.xy,0.,1.);
  float rare=pow(fract(seed.w*79.07),54.);
  gl_PointSize=max(1.6,viewport.w*(2.3+.5*seed.z+1.4*rare));
  float relief=.52+.38*cos(3.*a+t)+.10*sin(7.*a-3.*t);
  float intensity=(.021+.052*relief+1.35*pow(rare,6.))*(1.-.51*seed.z);
  radiance=channel*intensity;
}`;

// Bake the coloured glass once. The larger cells supply a tint, the
// smaller ones model local transmission. Alpha stores the aperture.
const windowMask = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;
vec2 hash(vec2 n){
  vec3 q=fract(n.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
vec3 facets(vec2 p){
  vec2 c=floor(p), f=fract(p);
  float a=5.;
  vec2 glass=vec2(0.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 k=vec2(i,j);
    vec2 t=hash(c+k);
    vec2 delta=k+.08+.84*t-f;
    float d=dot(delta,delta);
    if(d<a){a=d;glass=hash(c+k+12.5);}
  }
  return vec3(glass,sqrt(a));
}
float oval(vec2 d, vec2 radius, float blur){
  return 1.-smoothstep(1.-blur,1.+blur,length(d/radius));
}

void main(){
  vec2 x=(uv-.5)*2.4;
  float angle=atan(x.x,-x.y);
  float r=length(x);
  float phi=mod(angle+.2617994,.5235988)-.2617994;
  vec2 q=vec2(sin(phi),cos(phi))*r;
  vec3 a=facets(x*33.);
  vec3 b=facets(x*14.);
  float blur=.22+.38*b.r;
  float pane=oval(q-vec2(0.,.554),vec2(.067,.19),blur);
  pane+=oval(q-vec2(0.,.218),vec2(.043,.057),.48);
  pane+=oval(q-vec2(0.,.898),vec2(.069,.066),.47);
  vec2 mid=vec2(sin(.2618-abs(phi)),cos(.2618-abs(phi)))*r;
  pane+=oval(mid-vec2(0.,.777),vec2(.058,.093),.53);
  pane+=oval(mid-vec2(0.,.588),vec2(.023,.043),.5);
  float glass=exp(-4.2*a.z*a.z)*(.053+1.89*pow(a.r,3.))*(.13+1.05*b.r*b.r);

  vec3 gold=vec3(1.,.46,.056);
  vec3 blue=vec3(.078,.214,1.);
  vec3 jade=vec3(.31,.94,.13);
  vec3 jewel=b.g<.48 ? gold : (b.g<.72 ? blue : (b.g<.89 ? jade : vec3(.95,.095,.02)));
  result=vec4(jewel*glass*pane*pane,pane);
}`;

// The optical axis of each pitch is a point. Combine the octave-folded
// spectra in linear light, then sample the same glass at three focal widths.
const illuminate = `#version 300 es
precision highp float;
uniform sampler2D mask;
uniform sampler2D glass;
uniform vec2 origin[12];
uniform vec4 lamp[12];
uniform vec2 size;
uniform float breath;
in vec2 uv;
out vec4 result;
void main(){
  vec2 p=(uv-.5)*size;
  vec3 threads=texture(mask,uv).rgb;
  float dust=dot(threads,vec3(1.));
  vec3 field=vec3(0.);
  float energy=0.;
  for(int i=0;i<12;i++){
    vec3 c=lamp[i].rgb;
    float e=max(c.r,max(c.g,c.b));
    vec2 d=p-origin[i]*1.27;
    float r=dot(d,d);
    float broad=exp2(-6.3*r);
    float inner=broad*broad*broad*broad;
    float dose=e*(.18*broad+.89*inner)+lamp[i].a*(.56*inner+1.2*inner*inner);
    field+=c*(dose/max(e,.0001));
    energy+=dose;
  }
  vec3 hue=max(vec3(0.),field/max(energy,.0001));
  vec3 ink=mat3(vec3(.96,.73,.46),vec3(.18,.46,.74),vec3(.35,.32,.68))*threads;
  vec3 light=ink*.048*breath+vec3(.14,.096,.072)*dust*dust;
  vec2 st=p/2.4+.5;
  vec4 pane=.24*textureLod(glass,st,0.9)+.49*textureLod(glass,st,2.15)
             +.27*textureLod(glass,st,3.5);
  vec3 jewel=pane.rgb;
  float gain=dot(jewel,vec3(.68,.74,.77));
  vec3 warm=vec3(1.,.43,.14);
  vec3 lightThrough=2.45*jewel+(.64*hue+.24*warm)*gain;
  vec3 spill=(.028+.032*dust+.093*pane.a)*(.14*hue+.86*warm);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  light+=energy*(lightThrough+spill)*(1.+.28*grain);
  vec3 rgb=1.-exp(-light);
  vec3 color=mix(12.92*rgb,1.055*pow(rgb,vec3(1./2.4))-.055,step(.0031308,rgb));
  result=vec4(color,max(color.r,max(color.g,color.b)));
}
`;

type Draw = (w: number, h: number, scale: number, lamps: Float32Array, breath: number) => void;

function accelerated(gl: WebGL2RenderingContext) {
  const layer = shaderProgram(gl, pearl, dust);
  const output = shaderProgram(gl, screen, illuminate);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  function target(unit: number, width: number, height: number) {
    gl.activeTexture(unit);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, width, height);
    return texture;
  }
  const bake = shaderProgram(gl, screen, windowMask);
  const glass = target(gl.TEXTURE1, 768, 768);
  gl.useProgram(bake);
  gl.disableVertexAttribArray(0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteProgram(bake);
  const grains = 112000;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, constellation(3 * grains), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const channel = gl.getUniformLocation(layer, 'channel');
  const viewport = gl.getUniformLocation(layer, 'viewport');
  const lights = gl.getUniformLocation(output, 'lamp[0]');
  const size = gl.getUniformLocation(output, 'size');
  const exposure = gl.getUniformLocation(output, 'breath');
  gl.useProgram(output);
  gl.uniform1i(gl.getUniformLocation(output, 'glass'), 1);
  gl.uniform2fv(
    gl.getUniformLocation(output, 'origin[0]'),
    circle.flatMap(({ x, y }) => [x, y]),
  );
  let mask: WebGLTexture | null = null;
  let width = 0,
    height = 0,
    scale = 0;
  const draw: Draw = (w, h, s, lamps, breath) => {
    if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight || scale !== s) {
      width = gl.drawingBufferWidth;
      height = gl.drawingBufferHeight;
      scale = s;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.deleteTexture(mask);
      mask = target(gl.TEXTURE0, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.useProgram(layer);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform4f(viewport, 2 / w, -2 / h, s, width / w);
      const count = Math.min(grains, Math.max(800, Math.round(1.24 * s * s)));
      for (let k = 0; k < 3; k++) {
        gl.uniform3f(channel, Number(k === 0), Number(k === 1), Number(k === 2));
        gl.drawArrays(gl.POINTS, k * grains, count);
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(output);
    }
    gl.uniform2f(size, w / s, -h / s);
    gl.uniform1f(exposure, breath);
    gl.uniform4fv(lights, lamps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return {
    draw,
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteTexture(glass);
      gl.deleteTexture(mask);
      gl.deleteFramebuffer(frame);
      gl.deleteProgram(layer);
      gl.deleteProgram(output);
    },
  };
}

export function createRose(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: true });
  return gl ? accelerated(gl) : flat(canvas.getContext('2d')!);
}

// Without WebGL, stamp a cached group of coloured flecks for each pitch.
function flat(ctx: CanvasRenderingContext2D) {
  const seed = constellation(12 * 130);
  const tints = ['255,195,103', '250,164,82', '103,156,249', '159,231,96', '253,102,57'];
  const panes = circle.map((_, pc) => {
    const tile = document.createElement('canvas');
    tile.width = 272;
    tile.height = 456;
    const brush = tile.getContext('2d')!;
    brush.translate(136, 228);
    brush.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 130; i++) {
      const n = (pc * 130 + i) * 4;
      const a = 2 * Math.PI * seed[n];
      const r = Math.sqrt(seed[n + 1]);
      const [x, y, w, h] =
        i < 76
          ? [0, 0, 30, 74]
          : i < 94
            ? [0, 132, 24, 25]
            : i < 112
              ? [0, -134, 17, 21]
              : [80, 77, 21, 34];
      const u = x + Math.sin(a) * r * w,
        v = y + Math.cos(a) * r * h;
      const color = tints[Math.floor(seed[n + 2] * tints.length)];
      const size = 6 + seed[n + 3] * 10;
      const glow = brush.createRadialGradient(u, v, 0, u, v, size);
      glow.addColorStop(0, 'rgba(' + color + ',.74)');
      glow.addColorStop(0.45, 'rgba(' + color + ',.29)');
      glow.addColorStop(1, 'rgba(' + color + ',0)');
      brush.fillStyle = glow;
      brush.fillRect(u - size, v - size, size * 2, size * 2);
    }
    return tile;
  });
  const draw: Draw = (w, h, s, lamps, breath) => {
    ctx.setTransform(
      ctx.canvas.width / w,
      0,
      0,
      ctx.canvas.height / h,
      ctx.canvas.width / 2,
      ctx.canvas.height / 2,
    );
    ctx.clearRect(-w / 2, -h / 2, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.scale(s, s);
    circle.forEach(({ x, y }, i) => {
      const k = 4 * i;
      const e = Math.max(lamps[k], lamps[k + 1], lamps[k + 2]);
      const power = 1 - Math.exp(-e * 0.68 - lamps[k + 3] * 0.52);
      ctx.save();
      ctx.translate(x * 1.27, y * 1.27);
      ctx.rotate((i * Math.PI) / 6);
      if (power > 0) {
        const tint = Array.from(lamps.subarray(k, k + 3), (v, j) =>
          Math.round([149, 96, 63][j] + 106 * Math.max(0, v / e)),
        ).join(',');
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.51);
        glow.addColorStop(0, 'rgba(' + tint + ',.45)');
        glow.addColorStop(1, 'rgba(' + tint + ',0)');
        ctx.fillStyle = glow;
        ctx.globalAlpha = power;
        ctx.fillRect(-0.51, -0.51, 1.02, 1.02);
      }
      ctx.globalAlpha = 0.08 * breath + 0.88 * power;
      ctx.drawImage(panes[i], -0.34, -0.57, 0.68, 1.14);
      ctx.restore();
    });
  };
  return { draw, dispose() {} };
}
