import { circle } from './triangle';
import type { createLight } from './light';

type Band = ReturnType<typeof createLight>['bands'][number];
export type Point = { x: number; y: number; u: number; v: number };
type Layer = {
  begin: (width: number, height: number, scale: number) => void;
  draw: (line: Point[], band: Band, index: number, offset: number, power: number) => void;
  finish: (bands: Band[], lamps: Float32Array, bloom: number) => void;
  dispose: () => void;
};

// Paint the intensity of three optical bands into a texture. Mixing and
// output transfer stay on the GPU. No framebuffer readback in the render loop.
const vertex = `#version 300 es
layout(location=0) in vec3 v;
out float edge;
void main(){ gl_Position=vec4(v.xy,0.,1.); edge=v.z; }`;
const fringes = `#version 300 es
precision highp float;
in float edge;
uniform vec3 channel;
uniform vec2 wave;
out vec4 result;
void main(){
  float phase=(1420.*edge+wave.y)/wave.x;
  float distanceToCrest=abs(fract(phase+.5)-.5);
  float footprint=max(fwidth(phase),.002);
  float detail=1.-smoothstep(.18,.56,footprint);
  float fringe=.5+.5*cos(6.2831853*phase)*detail;
  float crest=1.-smoothstep(0.,.013+footprint,distanceToCrest);
  float envelope=pow(max(0.,1.-edge*edge),1.45);
  float filament=.5+.5*cos(6.2831853*phase*5.03);
  float thread=pow(filament,6.)*(1.-smoothstep(.04,.104,footprint));
  float silk=.5+.5*cos(6.2831853*phase*2.81);
  float hair=pow(silk,12.)*(1.-smoothstep(.064,.18,footprint));
  float energy=(.012+.033*fringe+.104*crest*detail+.105*thread+.064*hair)*envelope;
  result=vec4(channel*energy,1.);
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
  const layer = program(vertex, fringes),
    output = program(screen, mixLight);
  const channel = gl.getUniformLocation(layer, 'channel'),
    wave = gl.getUniformLocation(layer, 'wave'),
    colors = gl.getUniformLocation(output, 'spectrum'),
    lights = gl.getUniformLocation(output, 'lamp[0]'),
    size = gl.getUniformLocation(output, 'size'),
    spread = gl.getUniformLocation(output, 'bloom');
  gl.useProgram(output);
  gl.uniform2fv(
    gl.getUniformLocation(output, 'origin[0]'),
    circle.flatMap(({ x, y }) => [x, y]),
  );
  // Subdivide across the ribbon to prevent diagonal sawteeth when the
  // two edges twist past each other. Reuse a single static index buffer.
  const columns = 13;
  const vertices = new Float32Array(count * columns * 3);
  const indices = new Uint16Array(6 * count * (columns - 1));
  let at = 0;
  for (let i = 0; i < count; i++)
    for (let c = 0; c < columns - 1; c++) {
      const a = i * columns + c,
        b = ((i + 1) % count) * columns + c;
      indices.set([a, b, a + 1, b, b + 1, a + 1], at);
      at += 6;
    }
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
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
    scale = 1;
  return {
    begin(width, height, radius) {
      scale = radius;
      sx = 2 / width;
      sy = -2 / height;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      if (w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight) {
        w = gl.drawingBufferWidth;
        h = gl.drawingBufferHeight;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.viewport(0, 0, w, h);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(layer);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    draw(line, band, index, offset, power) {
      let n = 0;
      for (const v of line) {
        for (let c = 0; c < columns; c++) {
          const side = (2 * c) / (columns - 1) - 1;
          vertices[n++] = (v.x + side * v.u) * sx;
          vertices[n++] = (v.y + side * v.v) * sy;
          vertices[n++] = side;
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
      gl.uniform3f(
        channel,
        index === 0 ? power : 0,
        index === 1 ? power : 0,
        index === 2 ? power : 0,
      );
      gl.uniform2f(wave, band.nm, offset);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    },
    finish(bands, lamps, bloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.BLEND);
      gl.useProgram(output);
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
      gl.deleteBuffer(mesh);
      gl.deleteFramebuffer(frame);
      gl.deleteTexture(texture);
      gl.deleteProgram(layer);
      gl.deleteProgram(output);
    },
  };
}

// Lower-resolution fringe sampling for devices without WebGL 2.
function flat(ctx: CanvasRenderingContext2D): Layer {
  let radius = 0;
  return {
    begin(w, h, scale) {
      radius = scale;
      const d = ctx.canvas.width / w;
      ctx.setTransform(d, 0, 0, d, ctx.canvas.width / 2, ctx.canvas.height / 2);
      ctx.clearRect(-w, -h, 2 * w, 2 * h);
      ctx.globalCompositeOperation = 'lighter';
    },
    draw(line, band, index, offset, power) {
      const { r, g, b, nm } = band;
      const white = Math.max(r, g, b);
      ctx.strokeStyle =
        'rgb(' + [r, g, b].map((x) => Math.round(215 * (0.57 * white + 0.43 * x))).join(',') + ')';
      for (let strand = -14; strand <= 14; strand++) {
        const f = strand / 14;
        const fringe = 0.5 + 0.5 * Math.cos((2 * Math.PI * (1420 * f + offset)) / nm);
        ctx.globalAlpha = power * (0.06 + 0.22 * fringe) * (1 - f * f);
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const v of line) ctx.lineTo(v.x + v.u * f, v.y + v.v * f);
        ctx.closePath();
        ctx.stroke();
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
