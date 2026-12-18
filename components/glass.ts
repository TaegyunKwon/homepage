import { circle } from './triangle';
import { screen, shaderProgram } from './shader';

// Project the pitch circle obliquely onto one wall. Each glass pane has a
// permanent position, direction and focal length, shared by all its octaves.
const panes = circle.map(({ x, y }) => ({
  x: 0.98 * x - 0.28 * y + 0.07,
  y: 1.24 * y + 0.51 * x + 0.028,
  angle: -0.53 + 0.15 * x - 0.06 * y,
  length: 0.9 + 0.05 * x - 0.2 * y,
}));

// No time, pointer or camera uniforms. The wall and the twelve projections
// are static. Only the incident radiance of each colour can change.
const projection = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;
uniform vec2 size;
uniform vec4 pane[12];
uniform vec4 lamp[12];

float grain(vec2 p) {
  return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;
}
void main(){
  vec2 p=(vec2(uv.x,1.-uv.y)-.5)*size;
  vec3 sum=vec3(0.);
  float white=0.;
  for(int i=0;i<12;i++){
    // RGB carries the full spectrum. Alpha isolates the shorter reflection.
    float energy=max(lamp[i].r,max(lamp[i].g,lamp[i].b));
    float direct=lamp[i].a;
    if(energy==0.) continue;
    vec2 d=p-pane[i].xy;
    vec2 axis=pane[i].zw;
    float u=dot(d,axis);
    float v=dot(d,vec2(-axis.y,axis.x));
    // A soft, oblique projection. Slightly unequal edges come from
    // the cut of the glass and remain in the same place as it dims.
    float k=float(i);
    float b=v+.009*sin(11.*u+k)+.003*sin(38.*u+v*18.+k);
    float a=u+.014*sin(15.*v+k)+.062*cos(k*3.);
    vec2 dist=vec2(a*2.68,b*7.3);
    float r=length(dist)+.09*sin(k+5.*u);
    float penumbra=.63+.38*smoothstep(-.4,.24,u);
    float middle=1.-smoothstep(.75-penumbra,.86+penumbra,r);
    float edge=exp2(-3.1*u*u-23.*v*v);
    float spill=exp2(-.64*d.x*d.x-3.17*d.y*d.y);
    float core=1.-smoothstep(.22,1.04,r+.082*sin(4.*u+k));
    float flare=exp2(-21.*(u+.105)*(u+.105)-680.*(b+.035)*(b+.035));
    float exposure=.053*spill+.086*edge+(direct/energy)*(.98*middle+.06*edge);
    sum+=lamp[i].rgb*exposure;
    white+=direct*(.014*edge+.016*middle+.71*core*core+.31*flare);
  }
  float tooth=grain(gl_FragCoord.xy)+.4*grain(floor(gl_FragCoord.xy*.46));
  float peak=max(sum.x,max(sum.y,sum.z));
  // Roll saturated spectral colours gently into the screen gamut.
  vec3 unit=sum/max(.00001,peak);
  vec3 film=.5*(unit+sqrt(unit*unit+.009));
  vec3 light=film*peak*vec3(1.,.83,1.03)+white*vec3(1.,.89,.61);
  vec3 linear=1.-exp(-light*(1.+tooth*.18));
  vec3 color=pow(linear,vec3(.56));
  color=max(vec3(0.),color+tooth*min(peak*.72,.026));
  result=vec4(color,max(color.r,max(color.g,color.b)));
}`;

type Frame = (width: number, height: number, scale: number, lamps: Float32Array) => void;

function project(gl: WebGL2RenderingContext) {
  const program = shaderProgram(gl, screen, projection);
  gl.useProgram(program);
  const size = gl.getUniformLocation(program, 'size');
  const lights = gl.getUniformLocation(program, 'lamp[0]');
  gl.uniform4fv(
    gl.getUniformLocation(program, 'pane[0]'),
    panes.flatMap(({ x, y, angle, length }) => [
      x,
      y,
      Math.cos(angle) / length,
      Math.sin(angle) / length,
    ]),
  );
  const draw: Frame = (w, h, s, lamps) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(size, w / s, h / s);
    gl.uniform4fv(lights, lamps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return { draw, dispose: () => gl.deleteProgram(program) };
}

function flat(ctx: CanvasRenderingContext2D) {
  const draw: Frame = (w, h, s, lamps) => {
    const d = ctx.canvas.width / w;
    ctx.setTransform(d, 0, 0, ctx.canvas.height / h, ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.clearRect(-w / 2, -h / 2, w, h);
    ctx.globalCompositeOperation = 'lighter';
    function pool(x: number, y: number, rgb: string, power: number) {
      ctx.save();
      ctx.scale(x, y);
      const tint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, fade] of [
        [0, 1],
        [0.42, 0.78],
        [0.68, 0.28],
        [1, 0],
      ])
        tint.addColorStop(at, 'rgba(' + rgb + ',' + power * fade + ')');
      ctx.fillStyle = tint;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    panes.forEach(({ x, y, angle, length }, i) => {
      const power = Math.max(lamps[4 * i], lamps[4 * i + 1], lamps[4 * i + 2]);
      if (!power) return;
      const rgb = Array.from(lamps.subarray(4 * i, 4 * i + 3), (c) =>
        Math.round(255 * Math.max(0, c / power)),
      ).join(',');
      const brightness = 1 - Math.exp(-lamps[4 * i + 3]);
      ctx.save();
      ctx.translate(x * s, y * s);
      pool(1.56 * s, 0.94 * s, rgb, 0.34 * Math.sqrt(1 - Math.exp(-power)));
      ctx.rotate(angle);
      pool(0.68 * s * length, 0.23 * s * length, rgb, 0.91 * Math.sqrt(brightness));
      pool(0.39 * s * length, 0.105 * s * length, '255,237,209', 0.84 * brightness);
      ctx.restore();
    });
  };
  return { draw, dispose() {} };
}

export function createGlass(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: true });
  return gl ? project(gl) : flat(canvas.getContext('2d')!);
}
