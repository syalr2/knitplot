import { hatOrbitBrimStart, type HatOrbitModel } from "./hat-photo";
import { hatCameraTilt } from "./hat-projection";

const vertexSource = `
attribute vec4 aRing;
uniform vec4 uCamera;
uniform vec4 uModel;
varying vec2 vTex;
varying vec3 vNormal;
void main() {
  float rotation = aRing.z * 6.283185307 - uCamera.x;
  float lateral = sin(rotation);
  float forward = cos(rotation);
  float depth = forward * aRing.x * uModel.x;
  float h = aRing.y;
  gl_Position = vec4(lateral * aRing.x * uModel.y,
    ((h - uModel.w) * uCamera.z - depth * uCamera.y) * uModel.z,
    -(depth * uCamera.z + h * uCamera.y) * uCamera.w, 1.0);
  vTex = aAux;
  vNormal = vec3(lateral, forward / uModel.x, aRing.w);
}
`;

const fragmentSource = `
precision mediump float;
uniform float uPaired;
uniform sampler2D uKnit;
varying vec2 vTex;
varying vec3 vNormal;
void main() {
  vec3 n = normalize(vNormal);
  float light = mix(
    0.89 + 0.145 * dot(n, vec3(-0.23, 0.82, 0.52)),
    0.77 + 0.27 * max(0.0, dot(n, vec3(-0.15, 0.72, 0.68))),
    uPaired * (1.0 - step(0.75, vTex.y)));
  gl_FragColor = vec4(texture2D(uKnit, vTex).rgb * light, 1.0);
}
`;

/** Orbit the same surface and yarn colours as the full renderer. The yarn
 * is sampled once in fabric coordinates; a drag only moves lit triangles. */
export function createHatOrbit(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;
  const orbit = gl;
  function shader(kind: number, source: string) {
    const result = orbit.createShader(kind);
    if (!result) throw new Error("Could not create orbit shader");
    orbit.shaderSource(result, source);
    orbit.compileShader(result);
    if (!orbit.getShaderParameter(result, orbit.COMPILE_STATUS))
      throw new Error(orbit.getShaderInfoLog(result) ?? "Invalid orbit shader");
    return result;
  }
  const program = gl.createProgram();
  if (!program) return null;
  const vs = shader(gl.VERTEX_SHADER, "attribute vec2 aAux;\n" + vertexSource);
  const fs = shader(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  const vertices = gl.createBuffer();
  const indices = gl.createBuffer();
  const texture = gl.createTexture();
  const ring = gl.getAttribLocation(program, "aRing");
  const aux = gl.getAttribLocation(program, "aAux");
  const camera = gl.getUniformLocation(program, "uCamera");
  const modelUniform = gl.getUniformLocation(program, "uModel");
  const paired = gl.getUniformLocation(program, "uPaired");
  let mesh: HatOrbitModel | undefined;
  let count = 0;

  return {
    upload(model: HatOrbitModel, image: ImageData) {
      mesh = model;
      const points: number[] = [];
      const triangles: number[] = [];
      const slices = 128;
      const stride = slices + 1;
      function add(rings: HatOrbitModel["body"], brim: boolean) {
        const offset = points.length / 6;
        const margin = 0.5 / image.height;
        rings.forEach(({ h, radius }, row) => {
          const a = rings[Math.max(row - 1, 0)];
          const b = rings[Math.min(row + 1, rings.length - 1)];
          const slope = brim
            ? 0
            : (a.radius - b.radius) / Math.max(0.00001, b.h - a.h);
          const v = brim
            ? Math.min(
                1 - margin,
                hatOrbitBrimStart +
                  margin +
                  (1 - hatOrbitBrimStart - margin) *
                    ((h - model.brimMin) /
                      Math.max(0.00001, model.brimMax - model.brimMin)),
              )
            : Math.max(
                margin,
                Math.min(
                  hatOrbitBrimStart - margin,
                  (h / model.modelHeight) * hatOrbitBrimStart,
                ),
              );
          for (let i = 0; i < stride; i++) {
            const u = i / slices;
            points.push(radius, h, u, slope, u, v);
            if (row && i) {
              const here = offset + row * stride + i;
              triangles.push(
                here - stride - 1,
                here - stride,
                here - 1,
                here - stride,
                here,
                here - 1,
              );
            }
          }
        });
      }
      add(model.body, false);
      add(model.brim, true);
      count = triangles.length;
      orbit.bindBuffer(orbit.ARRAY_BUFFER, vertices);
      orbit.bufferData(
        orbit.ARRAY_BUFFER,
        new Float32Array(points),
        orbit.STATIC_DRAW,
      );
      orbit.bindBuffer(orbit.ELEMENT_ARRAY_BUFFER, indices);
      orbit.bufferData(
        orbit.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(triangles),
        orbit.STATIC_DRAW,
      );
      orbit.bindTexture(orbit.TEXTURE_2D, texture);
      orbit.texImage2D(
        orbit.TEXTURE_2D,
        0,
        orbit.RGBA,
        orbit.RGBA,
        orbit.UNSIGNED_BYTE,
        image,
      );
      orbit.texParameteri(
        orbit.TEXTURE_2D,
        orbit.TEXTURE_WRAP_T,
        orbit.CLAMP_TO_EDGE,
      );
      orbit.texParameteri(
        orbit.TEXTURE_2D,
        orbit.TEXTURE_MIN_FILTER,
        orbit.LINEAR_MIPMAP_LINEAR,
      );
      orbit.generateMipmap(orbit.TEXTURE_2D);
    },
    render(angle: number, tilt: number) {
      if (!mesh || orbit.isContextLost()) return false;
      const { width, height } = canvas;
      orbit.viewport(0, 0, width, height);
      orbit.clearColor(0, 0, 0, 0);
      orbit.clear(orbit.COLOR_BUFFER_BIT | orbit.DEPTH_BUFFER_BIT);
      orbit.enable(orbit.DEPTH_TEST);
      orbit.useProgram(program);
      orbit.uniform4f(
        camera,
        angle,
        Math.sin(tilt),
        Math.cos(tilt),
        1 / Math.max(1, mesh.modelHeight * 2),
      );
      orbit.uniform4f(
        modelUniform,
        mesh.depthRatio,
        (mesh.scale * 2) / width,
        (mesh.scale * 2) / height,
        ((mesh.modelHeight - mesh.brimHeight) * 0.976) /
          (2 * Math.cos(hatCameraTilt)),
      );
      orbit.uniform1f(paired, mesh.paired ? 1 : 0);
      orbit.enableVertexAttribArray(ring);
      orbit.enableVertexAttribArray(aux);
      orbit.vertexAttribPointer(ring, 4, orbit.FLOAT, false, 24, 0);
      orbit.vertexAttribPointer(aux, 2, orbit.FLOAT, false, 24, 16);
      orbit.drawElements(orbit.TRIANGLES, count, orbit.UNSIGNED_SHORT, 0);
      return true;
    },
    dispose() {
      orbit.deleteTexture(texture);
      orbit.deleteBuffer(vertices);
      orbit.deleteBuffer(indices);
      orbit.deleteProgram(program);
      orbit.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
