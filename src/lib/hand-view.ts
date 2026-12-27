// The 3D hand of <TactileSimulation>: the simulated Sharpa hand with its 206 taxels, turned freely by dragging.
// Plain WebGL 2. Mesh and taxels come from paper_viz/video/hand3d/export_hand.py (hand root frame, metres).
import hand from "../data/hand-taxels.json";
import meshUrl from "../assets/tactile-simulation/hand.bin?url";

type Quat = [number, number, number, number];

const FOV = 0.38; // rad, vertical
const SPIN = 0.45; // rad/s of the automatic turn
const MATERIAL: Record<string, [number, number, number]> = {
  body: [0.7, 0.72, 0.77],
  joint: [0.27, 0.29, 0.34],
  pad: [0.5, 0.52, 0.57],
};

const HAND_VS = `#version 300 es
layout(location=0) in vec3 position; layout(location=1) in vec3 normal;
uniform mat4 part, view, projection; uniform vec4 box;
out vec3 n, p;
void main() {
  vec4 q = view * part * vec4(box.xyz + position * box.w, 1.0);
  p = q.xyz; n = mat3(view) * mat3(part) * normal; gl_Position = projection * q;
}`;
const HAND_FS = `#version 300 es
precision highp float;
in vec3 n, p; uniform vec3 color; out vec4 o;
void main() {
  vec3 e = normalize(-p), m = normalize(n); if (dot(m, e) < 0.0) m = -m;
  vec3 key = normalize(vec3(-0.45, 0.7, 0.75)), fill = normalize(vec3(0.8, 0.05, 0.45));
  float light = 0.42 + 0.14 * m.y + 0.56 * max(dot(m, key), 0.0) + 0.2 * max(dot(m, fill), 0.0);
  float shine = pow(max(dot(m, normalize(key + e)), 0.0), 38.0) * 0.22;
  float rim = pow(1.0 - max(dot(m, e), 0.0), 3.0);
  o = vec4(color * light * (1.0 - 0.38 * rim) + shine, 1.0);
}`;
// One quad per taxel: its sensing disc in the tangent plane, or (dot > 0) a small ball at its center.
const TAXEL_VS = `#version 300 es
layout(location=0) in vec2 corner; layout(location=1) in vec3 center;
layout(location=2) in vec4 facing; layout(location=3) in vec3 tint;
uniform mat4 view, projection; uniform float dot_radius;
out vec2 uv; out vec3 c;
void main() {
  uv = corner * 1.15; c = tint;
  vec3 a = normalize(cross(facing.xyz, abs(facing.x) < 0.8 ? vec3(1, 0, 0) : vec3(0, 1, 0))), b = cross(facing.xyz, a);
  vec4 q = dot_radius > 0.0
    ? view * vec4(center, 1.0) + vec4(uv * dot_radius, 0.0, 0.0)
    : view * vec4(center + facing.xyz * 1e-4 + (a * uv.x + b * uv.y) * facing.w, 1.0);
  gl_Position = projection * q;
  gl_Position.z -= (dot_radius > 0.0 ? 8e-3 : 5e-3) * gl_Position.w; // 1 and 0.6 mm in front of the skin they lie on
}`;
const TAXEL_FS = `#version 300 es
precision highp float;
in vec2 uv; in vec3 c; uniform float dot_radius, strength; out vec4 o;
void main() {
  float r = length(uv), w = fwidth(r), a = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
  vec3 k = c;
  if (dot_radius > 0.0) k = c * (0.72 + 0.3 * sqrt(max(1.0 - r * r, 0.0)));
  else a *= mix(0.4, 0.85, smoothstep(0.86 - w, 0.86 + w, r));
  a *= strength; o = vec4(k * a, a);
}`;

const multiply = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turn = (x: number, y: number): Quat => {
  const angle = Math.hypot(x, y);
  const s = angle ? Math.sin(angle / 2) / angle : 0;
  return [x * s, y * s, 0, Math.cos(angle / 2)];
};
// Screen right = the hand's +y, up = its fingers (+z), towards the viewer = its palm normal (+x).
const PALM: Quat = [-0.5, -0.5, -0.5, 0.5];
const START = multiply(turn(0.2, 0), multiply(turn(0, -0.5), PALM));

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const result = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(result) ?? "WebGL program");
  return (name: string) => {
    gl.useProgram(result);
    return gl.getUniformLocation(result, name);
  };
}

/** Uploads the hand and returns its draw call. */
function scene(
  gl: WebGL2RenderingContext,
  bytes: ArrayBuffer,
  colors: Record<string, string>,
) {
  const fill = (target: number, data: AllowSharedBufferSource) => {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };

  const skin = program(gl, HAND_VS, HAND_FS);
  const meshes = hand.meshes.map((mesh) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const index = mesh.offset + mesh.vertices * 6;
    const normal = index + mesh.triangles * 6;
    fill(
      gl.ARRAY_BUFFER,
      new Uint16Array(bytes, mesh.offset, mesh.vertices * 3),
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 0, 0);
    fill(gl.ARRAY_BUFFER, new Int8Array(bytes, normal, mesh.vertices * 3));
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 0, 0);
    fill(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(bytes, index, mesh.triangles * 3),
    );
    return { ...mesh, vao };
  });
  const parts = hand.parts.map(({ mesh, kind, matrix: m }) => ({
    mesh: meshes[mesh],
    color: MATERIAL[kind],
    // Row-major 3 x 4 to column-major 4 x 4.
    matrix: [0, 1, 2, 3].flatMap((c) => [
      m[c],
      m[4 + c],
      m[8 + c],
      c === 3 ? 1 : 0,
    ]),
  }));

  const taxel = program(gl, TAXEL_VS, TAXEL_FS);
  const instances = hand.taxels.flatMap(({ region, data }) => {
    const hex = parseInt(colors[region].slice(1), 16);
    const tint = [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => v / 255);
    return data.map((values) => [...values, ...tint]);
  });
  const taxels = gl.createVertexArray();
  gl.bindVertexArray(taxels);
  fill(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  fill(gl.ARRAY_BUFFER, new Float32Array(instances.flat()));
  for (const [location, size, offset] of [
    [1, 3, 0],
    [2, 4, 12],
    [3, 3, 28],
  ]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 40, offset);
    gl.vertexAttribDivisor(location, 1);
  }
  gl.bindVertexArray(null);

  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return (view: number[], projection: number[]) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(skin("view"), false, view);
    gl.uniformMatrix4fv(skin("projection"), false, projection);
    const [part, box, color] = [skin("part"), skin("box"), skin("color")];
    for (const { mesh, matrix, color: rgb } of parts) {
      gl.uniformMatrix4fv(part, false, matrix);
      gl.uniform4f(box, mesh.min[0], mesh.min[1], mesh.min[2], mesh.size);
      gl.uniform3fv(color, rgb);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.triangles * 3, gl.UNSIGNED_SHORT, 0);
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(taxels);
    gl.uniformMatrix4fv(taxel("view"), false, view);
    gl.uniformMatrix4fv(taxel("projection"), false, projection);
    const [radius, strength] = [taxel("dot_radius"), taxel("strength")];
    // First the taxels that the hand hides, faintly, then the visible ones.
    for (const [compare, alpha] of [
      [gl.GREATER, 0.2],
      [gl.LEQUAL, 1],
    ]) {
      gl.depthFunc(compare);
      gl.uniform1f(strength, alpha);
      for (const size of [0, 0.00105]) {
        gl.uniform1f(radius, size);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, instances.length);
      }
    }
  };
}

export interface HandView {
  spinning: boolean;
  setVisible(visible: boolean): void;
  setSpinning(spinning: boolean): void;
  reset(): void;
}

/** Resolves once the first frame is drawn; rejects when WebGL 2 is not available. */
export async function createHandView(
  canvas: HTMLCanvasElement,
  colors: Record<string, string>,
  onSpin: (spinning: boolean) => void,
): Promise<HandView> {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    premultipliedAlpha: true,
  });
  if (!gl) throw new Error("WebGL 2 is not available");
  const response = await fetch(meshUrl);
  if (!response.ok) throw new Error(`Hand mesh: ${response.status}`);
  const bytes = await response.arrayBuffer();
  let render = scene(gl, bytes, colors);

  // The hand turns about the middle of its bounds and fits at every angle.
  const { center, radius } = hand.bounds;
  let pose = START;
  let velocity = [0, 0];
  let spinning = false;
  let visible = true;
  let dragging = false;
  let frame = 0;
  let last = 0;

  const draw = () => {
    if (gl.isContextLost()) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const [x, y, z, w] = pose;
    const r = [
      1 - 2 * (y * y + z * z),
      2 * (x * y + z * w),
      2 * (x * z - y * w),
      2 * (x * y - z * w),
      1 - 2 * (x * x + z * z),
      2 * (y * z + x * w),
      2 * (x * z + y * w),
      2 * (y * z - x * w),
      1 - 2 * (x * x + y * y),
    ];
    const f = 1 / Math.tan(FOV / 2);
    const aspect = width / height;
    const distance = (radius * f) / Math.min(1, aspect);
    const at = [0, 1, 2].map(
      (i) => -(r[i] * center[0] + r[3 + i] * center[1] + r[6 + i] * center[2]),
    );
    const near = distance - radius * 1.2;
    const far = distance + radius * 1.2;
    render(
      [
        ...r.slice(0, 3),
        0,
        ...r.slice(3, 6),
        0,
        ...r.slice(6, 9),
        0,
        at[0],
        at[1],
        at[2] - distance,
        1,
      ],
      [
        f / aspect,
        0,
        0,
        0,
        0,
        f,
        0,
        0,
        0,
        0,
        (far + near) / (near - far),
        -1,
        0,
        0,
        (2 * far * near) / (near - far),
        0,
      ],
    );
  };

  const rotate = (x: number, y: number) => {
    const q = multiply(turn(x, y), pose);
    const length = Math.hypot(...q);
    pose = q.map((v) => v / length) as Quat;
  };
  const tick = (time: number) => {
    frame = 0;
    const dt = Math.min((time - last) / 1000, 0.05);
    last = time;
    if (!dragging) {
      if (spinning) rotate(0, SPIN * dt);
      rotate(velocity[0] * dt, velocity[1] * dt);
      const decay = Math.exp(-5 * dt);
      velocity = velocity.map((v) => (Math.abs(v) < 0.02 ? 0 : v * decay));
    }
    draw();
    if (visible && (spinning || velocity.some(Boolean))) request();
  };
  const request = () => {
    if (frame || !visible) return;
    if (!spinning && !velocity.some(Boolean)) last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const setSpinning = (value: boolean) => {
    if (value === spinning) return;
    spinning = value;
    last = performance.now();
    onSpin(value);
    request();
  };

  // Dragging across the picture turns the hand by half a turn, in any direction.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let from = [0, 0, 0];
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    dragging = true;
    canvas.dataset.dragging = "true";
    velocity = [0, 0];
    from = [event.clientX, event.clientY, event.timeStamp];
    setSpinning(false);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging || !event.isPrimary) return;
    const scale = Math.PI / Math.min(canvas.clientWidth, canvas.clientHeight);
    const x = (event.clientY - from[1]) * scale;
    const y = (event.clientX - from[0]) * scale;
    const dt = Math.max(event.timeStamp - from[2], 1) / 1000;
    velocity = [
      velocity[0] * 0.6 + (x / dt) * 0.4,
      velocity[1] * 0.6 + (y / dt) * 0.4,
    ];
    from = [event.clientX, event.clientY, event.timeStamp];
    rotate(x, y);
    request();
  });
  const release = (event: PointerEvent) => {
    if (!dragging || !event.isPrimary) return;
    dragging = false;
    delete canvas.dataset.dragging;
    // Let go after holding still: the hand stays where it is.
    if (still.matches || event.timeStamp - from[2] > 80) velocity = [0, 0];
    velocity = velocity.map((v) => Math.max(-6, Math.min(6, v)));
    last = performance.now();
    request();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("keydown", (event) => {
    const step = {
      ArrowLeft: [0, -0.2],
      ArrowRight: [0, 0.2],
      ArrowUp: [-0.2, 0],
      ArrowDown: [0.2, 0],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    setSpinning(false);
    velocity = [0, 0];
    rotate(step[0], step[1]);
    request();
  });
  canvas.addEventListener("webglcontextlost", (event) =>
    event.preventDefault(),
  );
  canvas.addEventListener("webglcontextrestored", () => {
    render = scene(gl, bytes, colors);
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  draw();

  return {
    get spinning() {
      return spinning;
    },
    setVisible(value) {
      visible = value;
      last = performance.now();
      if (value) request();
    },
    setSpinning,
    reset() {
      setSpinning(false);
      velocity = [0, 0];
      pose = START;
      request();
    },
  };
}
