import { circle } from './triangle';
import { screen, shaderProgram } from './shader';

// A continuous, uneven sheet. Refract the pitch field through several
// thickness scales before sampling any colour. No contours or point lights.
const glass = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;
uniform sampler2D grain;
uniform vec2 origin[12];
uniform vec4 lamp[12];
uniform vec2 size;
uniform float time;
uniform float breath;
uniform vec3 playing;
uniform vec3 touch[3];

vec4 noise4(vec2 p) {
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return texture(grain,(floor(p)+f+.5)/128.)*2.-1.;
}
void main(){
  vec2 p=(vec2(uv.x,1.-uv.y)-.5)*size;
  float t=time;
  vec2 sway=vec2(sin(t*.83),cos(t*.67));
  mat2 turn=mat2(.8,.6,-.6,.8);
  vec2 q=p*vec2(.91,1.02);
  // Shift the illuminated material with the centre of the sounding register.
  // Pedal opens the field. Pressure changes the depth of the refraction.
  q.x+=.29*q.y;
  q+=vec2(.23*sin(.77*t),.21*sin(.91*t));
  q+=vec2(.36*playing.z-.19*playing.y,.58*playing.x);
  q*=1.-.22*playing.y;
  vec4 base=noise4(turn*q*.91+.55*sway+17.4);
  vec4 lens=noise4(1.54*q+.42*base.xy-.25*sway.yx+9.55);
  vec4 veins=noise4(turn*q*3.85+.54*lens.zw+.26*base.zw+21.3);
  vec4 ripples=noise4(q*9.4+.35*veins.xy+5.6);
  vec4 fleck=noise4(turn*q*33.+ripples.xy*.6);
  vec2 shift=.34*base.zw+.185*lens.xy+.067*veins.zw+.024*ripples.xy+.008*fleck.zy;
  float heat=0.;
  for(int j=0;j<3;j++){
    vec2 d=p-touch[j].xy;
    float e=touch[j].z*exp2(-4.8*dot(d,d));
    heat+=e;
    shift+=e*(vec2(d.y,-d.x)+.19*lens.zw);
  }
  vec2 ray=(q+shift*(1.+.45*playing.z))/breath;
  vec3 sum=vec3(0.);
  for(int i=0;i<12;i++){
    vec2 d=ray-origin[i]*1.46;
    float radius=dot(d,d);
    float soft=exp2(-(1.82-.5*playing.y)*radius);
    float focus=soft*soft*soft;
    sum+=lamp[i].rgb*mix(.43*soft+.57*focus,.73*soft+.27*focus,lamp[i].a);
  }
  float glassDepth=.82*base.x+.68*lens.z+.54*veins.x+.26*ripples.z+.13*fleck.x;
  float caustic=exp2(-11.*pow(abs(lens.w+.42*base.x+.32*veins.y+.08*ripples.w),2.));
  float transmission=exp2(glassDepth+1.68*caustic+.64*playing.z+1.55*heat);
  float brightness=length(max(sum,vec3(0.)));
  vec3 light=max(vec3(0.),mix(sum,vec3(brightness),.33)*vec3(1.19,.88,1.04));
  light*=transmission*.19/(1.+.64*brightness);
  // Compress bright overlaps gently and keep a little colour in the shadows.
  vec3 rgb=1.-exp(-light);
  vec3 color=mix(12.92*rgb,1.055*pow(rgb,vec3(1./2.4))-.055,step(.0031308,rgb));
  result=vec4(color,max(color.r,max(color.g,color.b)));
}`;

type Frame = (
  width: number,
  height: number,
  scale: number,
  time: number,
  breath: number,
  lamps: Float32Array,
  touch: Float32Array,
  playing?: Float32Array,
) => void;

function refract(gl: WebGL2RenderingContext) {
  const program = shaderProgram(gl, screen, glass);
  gl.useProgram(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const size = uniform('size'),
    time = uniform('time'),
    performance = uniform('playing'),
    breath = uniform('breath');
  const lights = uniform('lamp[0]'),
    fingers = uniform('touch[0]');
  gl.uniform2fv(
    uniform('origin[0]'),
    circle.flatMap(({ x, y }) => [x, y]),
  );
  const texture = gl.createTexture();
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 1986;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const draw: Frame = (w, h, s, phase, bloom, lamps, wake, playing) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(size, w / s, h / s);
    gl.uniform1f(time, phase);
    gl.uniform1f(breath, bloom);
    gl.uniform4fv(lights, lamps);
    gl.uniform3fv(fingers, wake);
    gl.uniform3f(performance, playing?.[0] ?? 0, playing?.[1] ?? 0, playing?.[2] ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return {
    draw,
    dispose() {
      gl.deleteProgram(program);
      gl.deleteTexture(texture);
    },
  };
}

function diffuse(ctx: CanvasRenderingContext2D) {
  const draw: Frame = (w, h, s, phase, bloom, lamps, wake, playing) => {
    const d = ctx.canvas.width / w;
    ctx.setTransform(d, 0, 0, d, ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.clearRect(-w, -h, 2 * w, 2 * h);
    ctx.globalCompositeOperation = 'lighter';
    function pool(x: number, y: number, radius: number, rgb: string, power: number) {
      const tint = ctx.createRadialGradient(x, y, 0, x, y, radius);
      for (const [at, fade] of [
        [0, 1],
        [0.32, 0.72],
        [0.68, 0.15],
        [1, 0],
      ])
        tint.addColorStop(at, 'rgba(' + rgb + ',' + power * fade + ')');
      ctx.fillStyle = tint;
      ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
    circle.forEach(({ x, y }, i) => {
      const color = lamps.subarray(4 * i, 4 * i + 3);
      const high = Math.max(color[0], color[1], color[2]);
      if (high < 0.001) return;
      const rgb = Array.from(color, (c) => Math.round(235 * (0.42 + (0.58 * c) / high))).join(',');
      pool(
        s * (1.7 * x + 0.42 * Math.sin(phase + i) + (playing?.[2] ?? 0) * 0.38),
        s * (1.4 * y + 0.33 * Math.cos(phase + i) - (playing?.[0] ?? 0) * 0.53),
        s * (1.42 + 0.52 * (playing?.[1] ?? 0)) * bloom,
        rgb,
        (0.78 * high) / (0.65 + high),
      );
    });
    for (let i = 0; i < 9; i += 3)
      pool(wake[i] * s, wake[i + 1] * s, s * 0.68, '255,238,207', wake[i + 2] * 0.26);
  };
  return { draw, dispose() {} };
}

export function createGlass(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: true });
  return gl ? refract(gl) : diffuse(canvas.getContext('2d')!);
}
