const canvas = document.getElementById("webgl-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Не знайдено canvas з ідентифікатором webgl-canvas.");
}

const statusMessage = document.getElementById("status");
if (!(statusMessage instanceof HTMLElement)) {
  throw new Error("Не знайдено елемент status для повідомлень.");
}

// Буфер глибини: окреме значення для кожного пікселя
const gl = canvas.getContext("webgl", { depth: true });
if (!gl) {
  statusMessage.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
  throw new Error("WebGL-контекст недоступний.");
}

// Вершинний шейдер 
const vertexShaderSource = `
  attribute vec3 aPosition;
  attribute vec3 aColor;
  uniform mat4 uViewMatrix;
  uniform mat4 uProjectionMatrix;
  varying vec3 vColor;

  void main() {
    gl_Position = uProjectionMatrix * uViewMatrix * vec4(aPosition, 1.0);
    vColor = aColor;
  }
`;
// Фрагментний шейдер
const fragmentShaderSource = `
  precision mediump float;
  varying vec3 vColor;

  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

// Додаємо до кожної вершини позицію та однаковий для всієї грані колір.
function createFaceData(color, positions) {
  const faceData = [];

  for (const position of positions) {
    faceData.push(
      position[0], position[1], position[2],
      color[0], color[1], color[2]
    );
  }

  return faceData;
}

// 6 граней куба (12 трикутників)
const cubeVertexData = [
  ...createFaceData([0.25, 0.72, 1.0], [
    [-1, -1, 1], [1, -1, 1], [1, 1, 1],
    [-1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ]),
  ...createFaceData([1.0, 0.68, 0.22], [
    [1, -1, -1], [1, 1, -1], [1, 1, 1],
    [1, -1, -1], [1, 1, 1], [1, -1, 1]
  ]),
  ...createFaceData([0.42, 0.88, 0.48], [
    [-1, 1, -1], [-1, 1, 1], [1, 1, 1],
    [-1, 1, -1], [1, 1, 1], [1, 1, -1]
  ]),
  ...createFaceData([0.92, 0.32, 0.38], [
    [-1, -1, -1], [-1, 1, -1], [1, 1, -1],
    [-1, -1, -1], [1, 1, -1], [1, -1, -1]
  ]),
  ...createFaceData([0.72, 0.42, 0.92], [
    [-1, -1, -1], [-1, -1, 1], [-1, 1, 1],
    [-1, -1, -1], [-1, 1, 1], [-1, 1, -1]
  ]),
  ...createFaceData([0.95, 0.82, 0.3], [
    [-1, -1, -1], [1, -1, -1], [1, -1, 1],
    [-1, -1, -1], [1, -1, 1], [-1, -1, 1]
  ])
];
// Перетворюємо вершини на компактний числовий масив для WebGL.
const cubeVertices = new Float32Array(cubeVertexData);

// Нормалізуємо вектор
function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);

  if (length === 0) {
    throw new Error("Не можна нормалізувати нульовий вектор.");
  }

  return vector.map((component) => component / length);
}

// Векторний добуток
function crossProduct(first, second) {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0]
  ];
}

// Скалярний добуток
function dotProduct(first, second) {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

// Матриця виду (камера, ціль, верх) 
function createLookAtMatrix(eye, target, up) {
  const backward = normalizeVector([
    eye[0] - target[0],
    eye[1] - target[1],
    eye[2] - target[2]
  ]);
  const right = normalizeVector(crossProduct(up, backward));
  const cameraUp = crossProduct(backward, right);

  return new Float32Array([
    right[0], cameraUp[0], backward[0], 0,
    right[1], cameraUp[1], backward[1], 0,
    right[2], cameraUp[2], backward[2], 0,
    -dotProduct(right, eye), -dotProduct(cameraUp, eye), -dotProduct(backward, eye), 1
  ]);
}

// Матриця ортографічної проєкції
function createOrthographicMatrix(left, right, bottom, top, near, far) {
  if (left === right || bottom === top || near === far) {
    throw new Error("Межі ортографічної проєкції не можуть збігатися.");
  }

  return new Float32Array([
    2 / (right - left), 0, 0, 0,
    0, 2 / (top - bottom), 0, 0,
    0, 0, -2 / (far - near), 0,
    -(right + left) / (right - left),
    -(top + bottom) / (top - bottom),
    -(far + near) / (far - near),
    1
  ]);
}

const viewMatrix = createLookAtMatrix([4, 4, 4], [0, 0, 0], [0, 1, 0]);
const viewHeight = 4;
const viewWidth = viewHeight * canvas.width / canvas.height;
const projectionMatrix = createOrthographicMatrix(
  -viewWidth / 2,
  viewWidth / 2,
  -viewHeight / 2,
  viewHeight / 2,
  1,
  10
);

// Компілюємо шейдери та з'єднуємо їх у програму
const program = createShaderProgram(gl);
gl.useProgram(program);

// Знаходимо в програмі шейдерів входи для позицій і кольорів вершин.
const positionLocation = gl.getAttribLocation(program, "aPosition");
const colorLocation = gl.getAttribLocation(program, "aColor");
const viewMatrixLocation = gl.getUniformLocation(program, "uViewMatrix");
const projectionMatrixLocation = gl.getUniformLocation(program, "uProjectionMatrix");

if (positionLocation < 0 || colorLocation < 0 ||
  viewMatrixLocation === null || projectionMatrixLocation === null
) {
  throw new Error("Не вдалося знайти атрибути вершин або матриці виду та проєкції.");
}

// Буфер
const cubeBuffer = gl.createBuffer();
if (!cubeBuffer) {
  throw new Error("Не вдалося створити буфер вершин куба.");
}

// Вхідні дані в буфер
gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer);
gl.bufferData(gl.ARRAY_BUFFER, cubeVertices, gl.STATIC_DRAW);

// Вершина = x, y, z, r, g, b
const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
const vertexStride = 6 * bytesPerFloat;

// x, y, z
gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, vertexStride, 0);
gl.enableVertexAttribArray(positionLocation);

// r, g, b
gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, vertexStride, 3 * bytesPerFloat);
gl.enableVertexAttribArray(colorLocation);

// Передаємо в шейдер положення камери та ортографічну проєкцію.
gl.uniformMatrix4fv(viewMatrixLocation, false, viewMatrix);
gl.uniformMatrix4fv(projectionMatrixLocation, false, projectionMatrix);

// Глибина
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.clearDepth(1.0);

gl.viewport(0, 0, canvas.width, canvas.height);
gl.clearColor(0.08, 0.12, 0.22, 1.0);

// `|` — побітове «або»
gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
gl.drawArrays(gl.TRIANGLES, 0, cubeVertices.length / 6);

statusMessage.textContent = "Кольоровий куб відображено в ортографічній проєкції.";

// Створюємо й компілюємо шейдер
function createShader(glContext, shaderType, source) {
  const shader = glContext.createShader(shaderType);

  if (!shader) {
    throw new Error("Не вдалося створити об'єкт шейдера.");
  }

  glContext.shaderSource(shader, source);
  glContext.compileShader(shader);

  if (!glContext.getShaderParameter(shader, glContext.COMPILE_STATUS)) {
    const errorMessage = glContext.getShaderInfoLog(shader) || "Невідома помилка компіляції шейдера.";
    glContext.deleteShader(shader);
    throw new Error(errorMessage);
  }

  return shader;
}

// Створюємо програму WebGL із двох скомпільованих шейдерів.
function createShaderProgram(glContext) {
  const vertexShader = createShader(glContext, glContext.VERTEX_SHADER, vertexShaderSource);
  let fragmentShader;

  try {
    // Фрагментний шейдер.
    fragmentShader = createShader(glContext, glContext.FRAGMENT_SHADER, fragmentShaderSource);
  } catch (error) {
    glContext.deleteShader(vertexShader);
    throw error;
  }

  const shaderProgram = glContext.createProgram();

  if (!shaderProgram) {
    glContext.deleteShader(vertexShader);
    glContext.deleteShader(fragmentShader);
    throw new Error("Не вдалося створити програму шейдерів WebGL.");
  }

  glContext.attachShader(shaderProgram, vertexShader);
  glContext.attachShader(shaderProgram, fragmentShader);
  glContext.linkProgram(shaderProgram);

  glContext.deleteShader(vertexShader);
  glContext.deleteShader(fragmentShader);

  if (!glContext.getProgramParameter(shaderProgram, glContext.LINK_STATUS)) {
    const errorMessage = glContext.getProgramInfoLog(shaderProgram) || "Невідома помилка з'єднання шейдерів.";
    glContext.deleteProgram(shaderProgram);
    throw new Error(errorMessage);
  }

  return shaderProgram;
}