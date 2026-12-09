const canvas = document.getElementById("webgl-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Не знайдено canvas з ідентифікатором webgl-canvas.");
}

const statusMessage = document.getElementById("status");
if (!(statusMessage instanceof HTMLElement)) {
  throw new Error("Не знайдено елемент status для повідомлень.");
}

const projectionButton = document.getElementById("projection-toggle");
if (!(projectionButton instanceof HTMLButtonElement)) {
  throw new Error("Не знайдено кнопку перемикання проєкції.");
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
  uniform mat4 uModelMatrix;
  uniform mat4 uViewMatrix;
  uniform mat4 uProjectionMatrix;
  varying vec3 vColor;

  void main() {
    gl_Position = uProjectionMatrix * uViewMatrix * uModelMatrix * vec4(aPosition, 1.0);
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

// Матриця перспективної проєкції за кутом огляду та межами глибини.
function createPerspectiveMatrix(fieldOfViewRadians, aspect, near, far) {
  if (fieldOfViewRadians <= 0 || fieldOfViewRadians >= Math.PI || aspect <= 0 || near <= 0 || far <= near) {
    throw new Error("Параметри перспективної проєкції мають бути в допустимих межах.");
  }

  const focalLength = 1 / Math.tan(fieldOfViewRadians / 2);
  const depthRange = near - far;

  return new Float32Array([
    focalLength / aspect, 0, 0, 0,
    0, focalLength, 0, 0,
    0, 0, (far + near) / depthRange, -1,
    0, 0, (2 * far * near) / depthRange, 0
  ]);
}

// Матриця моделді = переміщення + поворот + масштабування
function createModelMatrix(translation, rotationRadians, scale) {
  const cosine = Math.cos(rotationRadians);
  const sine = Math.sin(rotationRadians);

  return new Float32Array([
    cosine * scale[0], sine * scale[0], 0, 0,
    -sine * scale[1], cosine * scale[1], 0, 0,
    0, 0, scale[2], 0,
    translation[0], translation[1], translation[2], 1
  ]);
}

// Початкові значення перетворення
const modelTranslation = [0.12, 0, 0];
const modelRotationRadians = 20 * Math.PI / 180;
const modelScale = [0.85, 0.85, 0.85];
const rotationSpeed = 0.8;

const viewMatrix = createLookAtMatrix([4, 4, 4], [0, 0, 0], [0, 1, 0]);
const viewHeight = 4;
const viewWidth = viewHeight * canvas.width / canvas.height;
const orthographicProjectionMatrix = createOrthographicMatrix(
  -viewWidth / 2,
  viewWidth / 2,
  -viewHeight / 2,
  viewHeight / 2,
  1,
  10
);
const perspectiveProjectionMatrix = createPerspectiveMatrix(
  45 * Math.PI / 180,
  canvas.width / canvas.height,
  1,
  10
);

// Компілюємо шейдери та з'єднуємо їх у програму
const program = createShaderProgram(gl);
gl.useProgram(program);

// Знаходимо в програмі шейдерів входи для позицій і кольорів вершин.
const positionLocation = gl.getAttribLocation(program, "aPosition");
const colorLocation = gl.getAttribLocation(program, "aColor");
const modelMatrixLocation = gl.getUniformLocation(program, "uModelMatrix");
const viewMatrixLocation = gl.getUniformLocation(program, "uViewMatrix");
const projectionMatrixLocation = gl.getUniformLocation(program, "uProjectionMatrix");

if (
  positionLocation < 0 ||
  colorLocation < 0 ||
  modelMatrixLocation === null ||
  viewMatrixLocation === null ||
  projectionMatrixLocation === null
) {
  throw new Error("Не вдалося знайти атрибути вершин або одну з матриць перетворення.");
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

// Передаємо в шейдер матрицю виду, яка залишається сталою під час анімації.
gl.uniformMatrix4fv(viewMatrixLocation, false, viewMatrix);

// Глибина
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.clearDepth(1.0);

gl.viewport(0, 0, canvas.width, canvas.height);
gl.clearColor(0.08, 0.12, 0.22, 1.0);

let isPerspective = false;
const animationStartTime = performance.now();

// Оновлюємо текст інтерфейсу відповідно до активної проєкції.
function updateProjectionControls() {
  statusMessage.textContent = isPerspective
    ? "Куб обертається; режим: перспективна проєкція."
    : "Куб обертається; режим: ортографічна проєкція.";
  projectionButton.textContent = isPerspective
    ? "Перемкнути на ортографічну проєкцію"
    : "Перемкнути на перспективну проєкцію";
}

// Очищаємо полотно, оновлюємо перетворення й малюємо кадр анімації.
function drawScene(timestamp) {
  const elapsedSeconds = (timestamp - animationStartTime) / 1000;
  const currentRotation = modelRotationRadians + elapsedSeconds * rotationSpeed;
  const currentModelMatrix = createModelMatrix(modelTranslation, currentRotation, modelScale);
  const activeProjectionMatrix = isPerspective
    ? perspectiveProjectionMatrix
    : orthographicProjectionMatrix;

  gl.uniformMatrix4fv(modelMatrixLocation, false, currentModelMatrix);
  gl.uniformMatrix4fv(projectionMatrixLocation, false, activeProjectionMatrix);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, cubeVertices.length / 6);
  requestAnimationFrame(drawScene);
}

// Перемикаємо проєкцію; наступний кадр анімації перемалює сцену в новому режимі.
projectionButton.addEventListener("click", () => {
  isPerspective = !isPerspective;
  updateProjectionControls();
});

// Показуємо початковий режим і запускаємо безперервне малювання кадрів.
updateProjectionControls();
requestAnimationFrame(drawScene);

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