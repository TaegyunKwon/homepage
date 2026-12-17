import { circle } from './triangle';
import type { createLight } from './light';

type Band = ReturnType<typeof createLight>['bands'][number];
export type Point = { x: number; y: number; u: number; v: number };
type Layer = {
  begin: (width: number, height: number, scale: number) => void;
  draw: (
    line: Point[],
    band: Band,
    index: number,
    offset: number,
    power: number,
    phase: number,
  ) => void;
  finish: (bands: Band[], lamps: Float32Array, bloom: number) => void;
  dispose: () => void;
};

// Four stable coordinates per grain. Resizing the viewport samples a
// prefix of the same cloud, never a freshly randomised frame.
const grains = 24000;
function constellation(count: number) {
  let state = 234079;
  const data = new Float32Array(count * 4);
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = state / 4294967296;
  }
  return data;
}

// The centreline and its local width are streamed once for each voice.
// Advect grains in its coordinates. Joining the final sample to the first
// keeps every trajectory continuous across the seam.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 seed;
uniform highp sampler2D curve;
uniform vec4 viewport;
uniform vec3 wave;
uniform vec3 channel;
out vec3 radiance;
const float tau=6.283185307;
void main(){
  float time=wave.z;
  float phi=tau*seed.w;
  float a=tau*seed.x;
  float flow=.016*sin(time+phi)+.009*sin(1.8*time+a*3.);
  int count=textureSize(curve,0).x;
  float u=fract(seed.x+flow)*float(count);
  int i=int(u)%count;
  vec4 p=mix(texelFetch(curve,ivec2(i,0),0),
             texelFetch(curve,ivec2((i+1)%count,0),0),fract(u));
  float side=seed.y*2.-1.;
  float depth=seed.z*seed.z;
  float orbit=phi+time*(.55+depth)+.35*sin(a*2.+time);
  float scatter=.012+.15*depth*depth;
  vec2 offset=scatter*vec2(cos(orbit),sin(orbit+a*.45));
  vec2 pos=p.xy+p.zw*(side+.09*sin(orbit+a))+viewport.z*offset;
  gl_Position=vec4(pos*viewport.xy,0.,1.);
  float rare=pow(seed.w,18.);
  gl_PointSize=max(2.,viewport.w*(1.84+seed.z+1.8*rare));
  float fringe=.5+.5*cos(tau*(1420.*side+wave.y)/wave.x);
  float envelope=1.-.79*side*side;
  float intensity=(.065+.18*fringe+.31*rare)*envelope*(1.-.57*depth);
  radiance=channel*intensity;
}`;
const dust = `#version 300 es
precision highp float;
in vec3 radiance;
out vec4 result;
void main(){
  vec2 point=gl_PointCoord*2.-1.;
  float r2=dot(point,point);
  result=vec4(radiance*exp2(-4.5*r2)*(1.-smoothstep(.7,1.,r2)),1.);
}`;
const screen = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const mixLight = `#version 300 es
precision highp float;
uniform sampler2D mask;
uniform mat3 spectrum;
uniform vec2 origin[12];
uniform vec4 lamp[12];
uniform vec2 size;
uniform float bloom;
in vec2 uv;
out vec4 result;
void main(){
  // Fixed sources in pitch space. One broad field, a narrower penumbra
  // and a small luminous core. Add all spectra before display mapping.
  vec2 p=(uv-.5)*size;
  vec3 field=vec3(0.);
  for(int i=0;i<12;i++){
    vec2 d=(p-origin[i])/bloom;
    float r2=dot(d,d);
    // Derive all three Gaussian widths from one exponential per pitch.
    float wide=exp2(-4.4*r2);
    float mid=wide*wide;
    float pool=mid*mid;
    mid=pool*pool;
    float core=mid*mid*mid;
    core*=core;
    core*=core;
    float direct=.037*wide+.078*mid+.21*core;
    // Old pitches remain as pools of colour without duplicating the
    // bright pinpoints that identify the three currently playable notes.
    float residual=.010*wide+.093*pool+.052*mid;
    field+=lamp[i].rgb*mix(direct,residual,lamp[i].a);
  }
  vec3 threads=texture(mask,uv).rgb;
  vec3 light=.62*spectrum*threads+field*(1.+3.1*dot(threads,vec3(1.)));
  float white=max(light.r,max(light.g,light.b));
  vec3 rgb=max(vec3(0.),mix(light,vec3(white),.63)/(1.2353+white));
  vec3 color=mix(12.92*rgb,1.055*pow(rgb,vec3(1./2.4))-.055,step(.0031308,rgb));
  result=vec4(color,max(color.r,max(color.g,color.b)));
}`;

function accelerated(gl: WebGL2RenderingContext, count: number): Layer {
  function compile(type: number, src: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    return shader;
  }
  function program(v: string, f: string) {
    const p = gl.createProgram()!;
    for (const shader of [compile(gl.VERTEX_SHADER, v), compile(gl.FRAGMENT_SHADER, f)]) {
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p) ?? 'Shader error');
    return p;
  }
  const layer = program(vertex, dust),
    output = program(screen, mixLight);
  const channel = gl.getUniformLocation(layer, 'channel'),
    wave = gl.getUniformLocation(layer, 'wave'),
    viewport = gl.getUniformLocation(layer, 'viewport'),
    colors = gl.getUniformLocation(output, 'spectrum'),
    lights = gl.getUniformLocation(output, 'lamp[0]'),
    size = gl.getUniformLocation(output, 'size'),
    spread = gl.getUniformLocation(output, 'bloom');
  gl.useProgram(output);
  gl.uniform2fv(
    gl.getUniformLocation(output, 'origin[0]'),
    circle.flatMap(({ x, y }) => [x, y]),
  );
  const samples = new Float32Array(count * 4);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, constellation(3 * grains), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const curve = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, curve);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, count, 1, 0, gl.RGBA, gl.FLOAT, null);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  let w = 0,
    h = 0,
    sx = 0,
    sy = 0,
    scale = 1,
    visible = grains;
  return {
    begin(width, height, radius) {
      scale = radius;
      sx = 2 / width;
      sy = -2 / height;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      if (w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight) {
        w = gl.drawingBufferWidth;
        h = gl.drawingBufferHeight;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.viewport(0, 0, w, h);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(layer);
      gl.bindTexture(gl.TEXTURE_2D, curve);
      const density = w / width;
      visible = Math.min(grains, Math.max(700, Math.round(0.2 * radius * radius)));
      gl.uniform4f(viewport, sx, sy, radius, density);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    draw(line, band, index, offset, power, phase) {
      let n = 0;
      for (const v of line) {
        samples[n++] = v.x;
        samples[n++] = v.y;
        samples[n++] = v.u;
        samples[n++] = v.v;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, count, 1, gl.RGBA, gl.FLOAT, samples);
      gl.uniform3f(
        channel,
        index === 0 ? power : 0,
        index === 1 ? power : 0,
        index === 2 ? power : 0,
      );
      gl.uniform3f(wave, band.nm, offset, phase);
      gl.drawArrays(gl.POINTS, index * grains, visible);
    },
    finish(bands, lamps, bloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.BLEND);
      gl.useProgram(output);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform2f(size, 2 / (sx * scale), 2 / (sy * scale));
      gl.uniform4fv(lights, lamps);
      gl.uniform1f(spread, bloom);
      gl.uniformMatrix3fv(
        colors,
        false,
        bands.flatMap((b) => [b.r, b.g, b.b]),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteTexture(curve);
      gl.deleteFramebuffer(frame);
      gl.deleteTexture(texture);
      gl.deleteProgram(layer);
      gl.deleteProgram(output);
    },
  };
}

// Draw a sparser set of the same grains on devices without WebGL 2.
function flat(ctx: CanvasRenderingContext2D): Layer {
  let radius = 0;
  const count = 3600;
  const seeds = constellation(3 * count);
  return {
    begin(w, h, scale) {
      radius = scale;
      const d = ctx.canvas.width / w;
      ctx.setTransform(d, 0, 0, d, ctx.canvas.width / 2, ctx.canvas.height / 2);
      ctx.clearRect(-w, -h, 2 * w, 2 * h);
      ctx.globalCompositeOperation = 'lighter';
    },
    draw(line, band, index, offset, power, phase) {
      const { r, g, b, nm } = band;
      const white = Math.max(r, g, b);
      ctx.fillStyle =
        'rgb(' + [r, g, b].map((x) => Math.round(235 * (0.62 * white + 0.38 * x))).join(',') + ')';
      const visible = Math.min(count, Math.floor(radius * radius * 0.06));
      for (let i = 0; i < visible; i++) {
        const n = 4 * (i + count * index);
        const side = seeds[n + 1] * 2 - 1;
        const orbit = 6.2831853 * seeds[n + 3] + phase;
        const u = ((1 + seeds[n] + 0.016 * Math.sin(orbit)) % 1) * line.length;
        const a = line[Math.floor(u)],
          b = line[(Math.floor(u) + 1) % line.length],
          f = u % 1;
        const spread = radius * (0.012 + 0.15 * seeds[n + 2] ** 4);
        const x = (a.x + side * a.u) * (1 - f) + (b.x + side * b.u) * f + spread * Math.cos(orbit);
        const y = (a.y + side * a.v) * (1 - f) + (b.y + side * b.v) * f + spread * Math.sin(orbit);
        const fringe = 0.5 + 0.5 * Math.cos((6.2831853 * (1420 * side + offset)) / nm);
        const size = 0.8 + seeds[n + 2];
        ctx.globalAlpha = power * (0.19 + 0.41 * fringe) * (1 - 0.7 * side * side);
        ctx.fillRect(x, y, size, size);
      }
    },
    finish(_, lamps, bloom) {
      const reach = radius * bloom;
      if (!reach) return;
      circle.forEach((point, i) => {
        const start = i * 4;
        const history = lamps[start + 3];
        const channels = lamps.subarray(start, start + 3);
        const peak = Math.max(channels[0], channels[1], channels[2]);
        if (peak < 0.0001) return;
        const rgb = Array.from(channels, (c) => Math.round(255 * (0.62 + (0.38 * c) / peak))).join(
          ',',
        );
        const x = point.x * radius,
          y = point.y * radius;
        const light = ctx.createRadialGradient(x, y, 0, x, y, reach);
        for (const [r, direct, tail] of [
          [0, 0.63, 0.34],
          [0.055, 0.36, 0.32],
          [0.2, 0.17, 0.2],
          [0.5, 0.074, 0.045],
          [1, 0, 0],
        ]) {
          const strength = direct * (1 - history) + tail * history;
          const opacity = 1 - Math.exp(-strength * Math.sqrt(peak));
          light.addColorStop(r, 'rgba(' + rgb + ',' + opacity + ')');
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = light;
        ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
      });
      ctx.globalAlpha = 1;
    },
    dispose() {},
  };
}

export function createRibbons(canvas: HTMLCanvasElement, count: number) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: true });
  return gl ? accelerated(gl, count) : flat(canvas.getContext('2d')!);
}
