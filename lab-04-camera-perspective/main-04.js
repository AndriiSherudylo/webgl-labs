const canvas = document.getElementById("canvas");
const statusMessage = document.getElementById("status");

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Не знайдено canvas з ідентифікатором canvas.");
}

if (!(statusMessage instanceof HTMLElement)) {
  throw new Error("Не знайдено елемент status для повідомлень.");
}

function initGL() {
  const gl = canvas.getContext("webgl", { depth: true });

  if (!gl) {
    statusMessage.textContent = "Не вдалося створити WebGL-контекст.";
    throw new Error("WebGL-контекст недоступний.");
  }

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearDepth(1.0);
  gl.clearColor(0.08, 0.12, 0.22, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  return gl;
}

const gl = initGL();

// Вершинний шейдер перетворює локальні координати ящика в координати екрану.
const crateVertexShaderSource = `
  attribute vec3 aPosition;
  attribute vec3 aColor;

  uniform mat4 uModelMatrix;
  uniform mat4 uViewMatrix;
  uniform mat4 uPerspectiveMatrix;

  varying vec3 vColor;

  void main() {
    gl_Position = uPerspectiveMatrix * uViewMatrix * uModelMatrix * vec4(aPosition, 1.0);
    vColor = aColor;
  }
`;

// Фрагментний шейдер задає суцільний інтерпольований RGB-колір грані.
const crateFragmentShaderSource = `
  precision mediump float;

  varying vec3 vColor;

  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

// Власний вершинний шейдер кришки отримує окремі параметри моделі та проєкції.
const lidVertexShaderSource = `
  attribute vec3 aPosition;
  attribute vec3 aColor;

  uniform mat4 uModelMatrix;
  uniform mat4 uViewMatrix;
  uniform mat4 uPerspectiveMatrix;

  varying vec3 vColor;

  void main() {
    gl_Position = uPerspectiveMatrix * uViewMatrix * uModelMatrix * vec4(aPosition, 1.0);
    vColor = aColor;
  }
`;

// Власний фрагментний шейдер кришки задає її суцільний колір.
const lidFragmentShaderSource = `
  precision mediump float;

  varying vec3 vColor;

  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

// Компілюємо шейдер заданого типу та повертаємо готовий об'єкт шейдера.
function createShader(glContext, type, source) {
  const shader = glContext.createShader(type);

  if (!shader) {
    throw new Error("Не вдалося створити об'єкт шейдера.");
  }

  glContext.shaderSource(shader, source);
  glContext.compileShader(shader);

  if (!glContext.getShaderParameter(shader, glContext.COMPILE_STATUS)) {
    const message = glContext.getShaderInfoLog(shader) || "Не вдалося скомпілювати шейдер.";
    glContext.deleteShader(shader);
    throw new Error(message);
  }

  return shader;
}

// З'єднуємо вершинний і фрагментний шейдери в одну виконувану програму ящика.
function initCrateProgram(glContext) {
  const vertexShader = createShader(
    glContext,
    glContext.VERTEX_SHADER,
    crateVertexShaderSource
  );
  const fragmentShader = createShader(
    glContext,
    glContext.FRAGMENT_SHADER,
    crateFragmentShaderSource
  );
  const program = glContext.createProgram();

  if (!program) {
    glContext.deleteShader(vertexShader);
    glContext.deleteShader(fragmentShader);
    throw new Error("Не вдалося створити програму шейдерів ящика.");
  }

  glContext.attachShader(program, vertexShader);
  glContext.attachShader(program, fragmentShader);
  glContext.linkProgram(program);

  glContext.deleteShader(vertexShader);
  glContext.deleteShader(fragmentShader);

  if (!glContext.getProgramParameter(program, glContext.LINK_STATUS)) {
    const message = glContext.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери ящика.";
    glContext.deleteProgram(program);
    throw new Error(message);
  }

  return program;
}

// Створюємо окрему шейдерну програму для кришки.
function initLidProgram(glContext) {
  const vertexShader = createShader(
    glContext,
    glContext.VERTEX_SHADER,
    lidVertexShaderSource
  );
  const fragmentShader = createShader(
    glContext,
    glContext.FRAGMENT_SHADER,
    lidFragmentShaderSource
  );
  const program = glContext.createProgram();

  if (!program) {
    glContext.deleteShader(vertexShader);
    glContext.deleteShader(fragmentShader);
    throw new Error("Не вдалося створити програму шейдерів кришки.");
  }

  glContext.attachShader(program, vertexShader);
  glContext.attachShader(program, fragmentShader);
  glContext.linkProgram(program);

  glContext.deleteShader(vertexShader);
  glContext.deleteShader(fragmentShader);

  if (!glContext.getProgramParameter(program, glContext.LINK_STATUS)) {
    const message = glContext.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери кришки.";
    glContext.deleteProgram(program);
    throw new Error(message);
  }

  return program;
}

// Додаємо до кожної вершини грані однаковий RGB-колір.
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

// Кубічний ящик складається із шести граней по два трикутники на кожну грань.
const crateVertexData = [
  ...createFaceData([0.72, 0.42, 0.18], [
    [-1, -1, 1], [1, -1, 1], [1, 1, 1],
    [-1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ]),
  ...createFaceData([0.95, 0.58, 0.22], [
    [1, -1, -1], [1, 1, -1], [1, 1, 1],
    [1, -1, -1], [1, 1, 1], [1, -1, 1]
  ]),
  ...createFaceData([0.42, 0.75, 0.22], [
    [-1, 1, -1], [-1, 1, 1], [1, 1, 1],
    [-1, 1, -1], [1, 1, 1], [1, 1, -1]
  ]),
  ...createFaceData([0.18, 0.58, 0.72], [
    [-1, -1, -1], [-1, 1, -1], [1, 1, -1],
    [-1, -1, -1], [1, 1, -1], [1, -1, -1]
  ]),
  ...createFaceData([0.55, 0.32, 0.82], [
    [-1, -1, -1], [-1, -1, 1], [-1, 1, 1],
    [-1, -1, -1], [-1, 1, 1], [-1, 1, -1]
  ]),
  ...createFaceData([0.95, 0.78, 0.28], [
    [-1, -1, -1], [1, -1, -1], [1, -1, 1],
    [-1, -1, -1], [1, -1, 1], [-1, -1, 1]
  ])
];

const crateVertices = new Float32Array(crateVertexData);

// Кришка має масштабовані координати ящика вздовж X і Z та товщину вздовж Y.
const lidWidth = 1.12;
const lidHeight = 0.14;
const lidCenterY = 1.08;
const lidVertexData = [
  ...createFaceData([0.92, 0.30, 0.30], [
    [-lidWidth, lidCenterY - lidHeight, lidWidth], [lidWidth, lidCenterY - lidHeight, lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [-lidWidth, lidCenterY - lidHeight, lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [-lidWidth, lidCenterY + lidHeight, lidWidth]
  ]),
  ...createFaceData([0.72, 0.18, 0.18], [
    [lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [lidWidth, lidCenterY - lidHeight, lidWidth]
  ]),
  ...createFaceData([1.0, 0.45, 0.38], [
    [-lidWidth, lidCenterY + lidHeight, -lidWidth],
    [-lidWidth, lidCenterY + lidHeight, lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [-lidWidth, lidCenterY + lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, lidWidth],
    [lidWidth, lidCenterY + lidHeight, -lidWidth]
  ]),
  ...createFaceData([0.55, 0.24, 0.20], [
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [-lidWidth, lidCenterY + lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, -lidWidth],
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY + lidHeight, -lidWidth],
    [lidWidth, lidCenterY - lidHeight, -lidWidth]
  ]),
  ...createFaceData([0.82, 0.22, 0.25], [
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [-lidWidth, lidCenterY - lidHeight, lidWidth],
    [-lidWidth, lidCenterY + lidHeight, lidWidth],
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [-lidWidth, lidCenterY + lidHeight, lidWidth],
    [-lidWidth, lidCenterY + lidHeight, -lidWidth]
  ]),
  ...createFaceData([0.68, 0.16, 0.16], [
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY - lidHeight, lidWidth],
    [-lidWidth, lidCenterY - lidHeight, -lidWidth],
    [lidWidth, lidCenterY - lidHeight, lidWidth],
    [-lidWidth, lidCenterY - lidHeight, lidWidth]
  ])
];

const lidVertices = new Float32Array(lidVertexData);

// Нормалізуємо вектор для правильних осей камери.
function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);

  if (length === 0) {
    throw new Error("Не можна нормалізувати нульовий вектор.");
  }

  return vector.map((component) => component / length);
}

// Векторний добуток знаходить один із напрямних векторів базису камери.
function crossProduct(first, second) {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0]
  ];
}

// Скалярний добуток обчислює зміщення камери вздовж кожної осі базису.
function dotProduct(first, second) {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

// Матриця виду переносить координати сцени в систему координат камери.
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

// Матриця перспективи задає поле огляду, співвідношення сторін і межі глибини.
function createPerspectiveMatrix(fieldOfViewRadians, aspect, near, far) {
  if (fieldOfViewRadians <= 0 || fieldOfViewRadians >= Math.PI || aspect <= 0 || near <= 0 || far <= near) {
    throw new Error("Некоректні параметри перспективної проєкції.");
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

// Матриця моделі спочатку масштабує об'єкт, потім повертає його навколо X і Y.
function createModelMatrix(rotationXRadians, rotationYRadians) {
  const cosineX = Math.cos(rotationXRadians);
  const sineX = Math.sin(rotationXRadians);
  const cosineY = Math.cos(rotationYRadians);
  const sineY = Math.sin(rotationYRadians);

  const rotationX = new Float32Array([
    1, 0, 0, 0,
    0, cosineX, sineX, 0,
    0, -sineX, cosineX, 0,
    0, 0, 0, 1
  ]);
  const rotationY = new Float32Array([
    cosineY, 0, -sineY, 0,
    0, 1, 0, 0,
    sineY, 0, cosineY, 0,
    0, 0, 0, 1
  ]);

  return multiplyMatricesColumnMajor(rotationY, rotationX);
}

// Множимо матриці стовпцевим порядком для ланцюжка подальших перетворень.
function multiplyMatricesColumnMajor(first, second) {
  const result = new Float32Array(16);

  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      result[column * 4 + row] =
        first[row] * second[column * 4] +
        first[4 + row] * second[column * 4 + 1] +
        first[8 + row] * second[column * 4 + 2] +
        first[12 + row] * second[column * 4 + 3];
    }
  }

  return result;
}

// Створюємо матрицю переміщення для положення кришки відносно осі відкриття.
function createTranslationMatrix(tx, ty, tz) {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    tx, ty, tz, 1
  ]);
}

// Створюємо поворот навколо осі X для відкривання кришки.
function createRotationXMatrix(radians) {
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  return new Float32Array([
    1, 0, 0, 0,
    0, cosine, sine, 0,
    0, -sine, cosine, 0,
    0, 0, 0, 1
  ]);
}

// Малюємо ящик у перспективній сцені з початковим поворотом 30° навколо X і Y.
function drawCrate(modelMatrix) {
  const crateProgram = initCrateProgram(gl);
  gl.useProgram(crateProgram);

  const positionLocation = gl.getAttribLocation(crateProgram, "aPosition");
  const colorLocation = gl.getAttribLocation(crateProgram, "aColor");
  const modelMatrixLocation = gl.getUniformLocation(crateProgram, "uModelMatrix");
  const viewMatrixLocation = gl.getUniformLocation(crateProgram, "uViewMatrix");
  const perspectiveMatrixLocation = gl.getUniformLocation(crateProgram, "uPerspectiveMatrix");

  if (
    positionLocation < 0 ||
    colorLocation < 0 ||
    modelMatrixLocation === null ||
    viewMatrixLocation === null ||
    perspectiveMatrixLocation === null
  ) {
    throw new Error("Не вдалося знайти атрибути або матриці шейдера ящика.");
  }

  const crateBuffer = gl.createBuffer();

  if (!crateBuffer) {
    throw new Error("Не вдалося створити буфер вершин ящика.");
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, crateBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, crateVertices, gl.STATIC_DRAW);

  // Запис вершини має шість чисел: x, y, z, r, g, b.
  const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
  const vertexStride = 6 * bytesPerFloat;

  gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, vertexStride, 0);
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, vertexStride, 3 * bytesPerFloat);
  gl.enableVertexAttribArray(colorLocation);

  const viewMatrix = createLookAtMatrix([4, 3, 6], [0, 0, 0], [0, 1, 0]);
  const perspectiveMatrix = createPerspectiveMatrix(
    45 * Math.PI / 180,
    canvas.width / canvas.height,
    1,
    10
  );

  gl.uniformMatrix4fv(modelMatrixLocation, false, modelMatrix);
  gl.uniformMatrix4fv(viewMatrixLocation, false, viewMatrix);
  gl.uniformMatrix4fv(perspectiveMatrixLocation, false, perspectiveMatrix);

  gl.drawArrays(gl.TRIANGLES, 0, crateVertices.length / 6);
}

// Малюємо кришку окремою шейдерною програмою.
function drawLid(modelMatrix) {
  const lidProgram = initLidProgram(gl);
  gl.useProgram(lidProgram);

  const positionLocation = gl.getAttribLocation(lidProgram, "aPosition");
  const colorLocation = gl.getAttribLocation(lidProgram, "aColor");
  const modelMatrixLocation = gl.getUniformLocation(lidProgram, "uModelMatrix");
  const viewMatrixLocation = gl.getUniformLocation(lidProgram, "uViewMatrix");
  const perspectiveMatrixLocation = gl.getUniformLocation(lidProgram, "uPerspectiveMatrix");

  if (
    positionLocation < 0 ||
    colorLocation < 0 ||
    modelMatrixLocation === null ||
    viewMatrixLocation === null ||
    perspectiveMatrixLocation === null
  ) {
    throw new Error("Не вдалося знайти атрибути або матриці шейдера кришки.");
  }

  const lidBuffer = gl.createBuffer();

  if (!lidBuffer) {
    throw new Error("Не вдалося створити буфер вершин кришки.");
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, lidBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, lidVertices, gl.STATIC_DRAW);

  // Запис вершини кришки містить x, y, z, r, g, b.
  const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
  const vertexStride = 6 * bytesPerFloat;

  gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, vertexStride, 0);
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, vertexStride, 3 * bytesPerFloat);
  gl.enableVertexAttribArray(colorLocation);

  const viewMatrix = createLookAtMatrix([4, 3, 6], [0, 0, 0], [0, 1, 0]);
  const perspectiveMatrix = createPerspectiveMatrix(
    45 * Math.PI / 180,
    canvas.width / canvas.height,
    1,
    10
  );

  gl.uniformMatrix4fv(modelMatrixLocation, false, modelMatrix);
  gl.uniformMatrix4fv(viewMatrixLocation, false, viewMatrix);
  gl.uniformMatrix4fv(perspectiveMatrixLocation, false, perspectiveMatrix);

  gl.drawArrays(gl.TRIANGLES, 0, lidVertices.length / 6);
}

let sceneRotationY = 30 * Math.PI / 180;
let lidOpeningAngle = 0;
const sceneRotationX = 30 * Math.PI / 180;
const angleStep = 5 * Math.PI / 180;

// Перемальовуємо ящик і кришку після кожної стрілки клавіатури.
function renderScene() {
  const sceneModelMatrix = createModelMatrix(sceneRotationX, sceneRotationY);
  const hinge = [0, lidCenterY - lidHeight, -lidWidth];
  const moveToHinge = createTranslationMatrix(hinge[0], hinge[1], hinge[2]);
  const moveFromHinge = createTranslationMatrix(-hinge[0], -hinge[1], -hinge[2]);
  // Додатний локальний кут у поточній системі повертає передній край униз,
  // тому для відкриття вгору передаємо кришці від'ємний кут.
  const lidRotation = createRotationXMatrix(-lidOpeningAngle);
  const lidLocalMatrix = multiplyMatricesColumnMajor(
    moveToHinge,
    multiplyMatricesColumnMajor(lidRotation, moveFromHinge)
  );
  const lidModelMatrix = multiplyMatricesColumnMajor(sceneModelMatrix, lidLocalMatrix);

  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  drawCrate(sceneModelMatrix);
  drawLid(lidModelMatrix);

  const sceneDegrees = Math.round(sceneRotationY * 180 / Math.PI);
  const lidDegrees = Math.round(lidOpeningAngle * 180 / Math.PI);
  statusMessage.textContent =
    `Ящик і кришка: поворот Y ${sceneDegrees}°; кришка ${lidDegrees}°`;
}

// Стрілки вліво/вправо повертають ящик і кришку навколо Y.
// Стрілки вгору/вниз змінюють лише кут відкриття кришки.
window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    sceneRotationY -= angleStep;
  } else if (event.key === "ArrowRight") {
    sceneRotationY += angleStep;
  } else if (event.key === "ArrowUp") {
    lidOpeningAngle = Math.min(lidOpeningAngle + angleStep, 90 * Math.PI / 180);
  } else if (event.key === "ArrowDown") {
    lidOpeningAngle = Math.max(lidOpeningAngle - angleStep, 0);
  } else {
    return;
  }

  event.preventDefault();
  renderScene();
});

try {
  canvas.focus();
  renderScene();
} catch (error) {
  statusMessage.textContent = `Не вдалося намалювати ящик із кришкою: ${error.message}`;
  console.error(error);
}