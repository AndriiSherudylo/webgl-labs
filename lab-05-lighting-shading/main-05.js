const canvas = document.getElementById("canvas");
const statusMessage = document.getElementById("status");

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Не знайдено canvas з ідентифікатором canvas.");
}
if (!(statusMessage instanceof HTMLElement)) {
  throw new Error("Не знайдено елемент status.");
}

const gl = canvas.getContext("webgl", { depth: true });
if (!gl) {
  statusMessage.textContent = "Не вдалося створити WebGL-контекст.";
  throw new Error("WebGL-контекст недоступний.");
}

const vertexShaderSource = `
  attribute vec3 aPosition;
  attribute vec3 aNormal;

  uniform mat4 uModelMatrix;
  uniform mat4 uViewMatrix;
  uniform mat4 uPerspectiveMatrix;
  uniform mat3 uNormalMatrix;

  varying vec3 vPosition;
  varying vec3 vNormal;

  void main() {
    vec4 worldPosition = uModelMatrix * vec4(aPosition, 1.0);
    vPosition = worldPosition.xyz;
    vNormal = normalize(uNormalMatrix * aNormal);
    gl_Position = uPerspectiveMatrix * uViewMatrix * worldPosition;
  }
`;

const fragmentShaderSource = `
  precision mediump float;

  varying vec3 vPosition;
  varying vec3 vNormal;

  uniform vec3 uLightPosition;
  uniform vec3 uLightColor;
  uniform vec3 uAmbientColor;
  uniform vec3 uObjectColor;
  uniform vec3 uViewPosition;
  uniform float uShininess;
  uniform float uDiffuseCoefficient;
  uniform float uSpecularCoefficient;
  uniform float uAttenuation;

  void main() {
    vec3 normal = normalize(vNormal);
    // Відстань до джерела зменшує яскравість із ростом квадрата відстані.
    float distanceToLight = length(uLightPosition - vPosition);
    float attenuation = 1.0 / (1.0 + uAttenuation * distanceToLight * distanceToLight);
    vec3 lightDirection = normalize(uLightPosition - vPosition);
    vec3 viewDirection = normalize(uViewPosition - vPosition);
    vec3 reflectionDirection = reflect(-lightDirection, normal);

    float diffuseFactor = max(dot(normal, lightDirection), 0.0);
    float specularFactor = pow(max(dot(viewDirection, reflectionDirection), 0.0), uShininess);

    // Коефіцієнти керують силою дифузного й дзеркального відбиття.
    vec3 ambient = uAmbientColor * uObjectColor;
    vec3 diffuse = uLightColor * uObjectColor * uDiffuseCoefficient * diffuseFactor * attenuation;
    vec3 specular = uLightColor * uSpecularCoefficient * specularFactor * attenuation;

    gl_FragColor = vec4(ambient + diffuse + specular, 1.0);
  }
`;

function createShader(type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Не вдалося створити шейдер.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || "Помилка компіляції шейдера.");
  }
  return shader;
}

function createProgram() {
  const vertexShader = createShader(gl.VERTEX_SHADER, vertexShaderSource);
  const fragmentShader = createShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
  const program = gl.createProgram();
  if (!program) throw new Error("Не вдалося створити шейдерну програму.");

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "Помилка з'єднання шейдерної програми.");
  }
  return program;
}

function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function crossProduct(first, second) {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0]
  ];
}

function dotProduct(first, second) {
  return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

function createLookAtMatrix(eye, target, up) {
  const backward = normalizeVector([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const right = normalizeVector(crossProduct(up, backward));
  const cameraUp = crossProduct(backward, right);
  return new Float32Array([
    right[0], cameraUp[0], backward[0], 0,
    right[1], cameraUp[1], backward[1], 0,
    right[2], cameraUp[2], backward[2], 0,
    -dotProduct(right, eye), -dotProduct(cameraUp, eye), -dotProduct(backward, eye), 1
  ]);
}

function createPerspectiveMatrix(fieldOfViewRadians, aspect, near, far) {
  const focalLength = 1 / Math.tan(fieldOfViewRadians / 2);
  const depthRange = near - far;
  return new Float32Array([
    focalLength / aspect, 0, 0, 0,
    0, focalLength, 0, 0,
    0, 0, (far + near) / depthRange, -1,
    0, 0, (2 * far * near) / depthRange, 0
  ]);
}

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

function createRotationYMatrix(radians) {
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return new Float32Array([
    cosine, 0, -sine, 0,
    0, 1, 0, 0,
    sine, 0, cosine, 0,
    0, 0, 0, 1
  ]);
}

// Будуємо модельну матрицю джерела: однаковий масштаб і положення у світовому просторі.
function createScaleTranslationMatrix(position, scale) {
  return new Float32Array([
    scale, 0, 0, 0,
    0, scale, 0, 0,
    0, 0, scale, 0,
    position[0], position[1], position[2], 1
  ]);
}

function createNormalMatrix(modelMatrix) {
  const inverseTranspose = new Float32Array(9);
  const a = modelMatrix;
  const scaleCorrection = 1;

  inverseTranspose[0] = a[0] * scaleCorrection;
  inverseTranspose[1] = a[1] * scaleCorrection;
  inverseTranspose[2] = a[2] * scaleCorrection;
  inverseTranspose[3] = a[4] * scaleCorrection;
  inverseTranspose[4] = a[5] * scaleCorrection;
  inverseTranspose[5] = a[6] * scaleCorrection;
  inverseTranspose[6] = a[8] * scaleCorrection;
  inverseTranspose[7] = a[9] * scaleCorrection;
  inverseTranspose[8] = a[10] * scaleCorrection;
  return inverseTranspose;
}

// Будуємо UV-сферу: кожна вершина має положення і нормаль поверхні.
function createSphere(radius, longitudeSegments, latitudeSegments) {
  const vertices = [];
  for (let latitude = 0; latitude <= latitudeSegments; latitude += 1) {
    const theta = latitude * Math.PI / latitudeSegments;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let longitude = 0; longitude <= longitudeSegments; longitude += 1) {
      const phi = longitude * 2 * Math.PI / longitudeSegments;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const normal = [cosPhi * sinTheta, cosTheta, sinPhi * sinTheta];
      vertices.push(
        radius * normal[0], radius * normal[1], radius * normal[2],
        normal[0], normal[1], normal[2]
      );
    }
  }

  const indices = [];
  for (let latitude = 0; latitude < latitudeSegments; latitude += 1) {
    for (let longitude = 0; longitude < longitudeSegments; longitude += 1) {
      const first = latitude * (longitudeSegments + 1) + longitude;
      const second = first + longitudeSegments + 1;
      indices.push(first, second, first + 1, second, second + 1, first + 1);
    }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices)
  };
}

const sphere = createSphere(1.35, 32, 24);
const program = createProgram();

gl.viewport(0, 0, canvas.width, canvas.height);
gl.enable(gl.DEPTH_TEST);
gl.depthFunc(gl.LEQUAL);
gl.clearColor(0.86, 0.91, 0.95, 1);

const positionLocation = gl.getAttribLocation(program, "aPosition");
const normalLocation = gl.getAttribLocation(program, "aNormal");
const modelLocation = gl.getUniformLocation(program, "uModelMatrix");
const viewLocation = gl.getUniformLocation(program, "uViewMatrix");
const perspectiveLocation = gl.getUniformLocation(program, "uPerspectiveMatrix");
const normalMatrixLocation = gl.getUniformLocation(program, "uNormalMatrix");
const lightPositionLocation = gl.getUniformLocation(program, "uLightPosition");
const lightColorLocation = gl.getUniformLocation(program, "uLightColor");
const ambientColorLocation = gl.getUniformLocation(program, "uAmbientColor");
const objectColorLocation = gl.getUniformLocation(program, "uObjectColor");
const viewPositionLocation = gl.getUniformLocation(program, "uViewPosition");
const shininessLocation = gl.getUniformLocation(program, "uShininess");
const diffuseCoefficientLocation = gl.getUniformLocation(program, "uDiffuseCoefficient");
const specularCoefficientLocation = gl.getUniformLocation(program, "uSpecularCoefficient");
const attenuationLocation = gl.getUniformLocation(program, "uAttenuation");

if (
  positionLocation < 0 ||
  normalLocation < 0 ||
  modelLocation === null ||
  viewLocation === null ||
  perspectiveLocation === null ||
  normalMatrixLocation === null ||
  lightPositionLocation === null ||
  lightColorLocation === null ||
  ambientColorLocation === null ||
  objectColorLocation === null ||
  viewPositionLocation === null ||
  shininessLocation === null ||
  diffuseCoefficientLocation === null ||
  specularCoefficientLocation === null ||
  attenuationLocation === null
) {
  throw new Error("Не вдалося отримати всі змінні шейдерної програми.");
}

const vertexBuffer = gl.createBuffer();
const indexBuffer = gl.createBuffer();
if (!vertexBuffer || !indexBuffer) throw new Error("Не вдалося створити буфери.");

gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
gl.bufferData(gl.ARRAY_BUFFER, sphere.vertices, gl.STATIC_DRAW);

const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, stride, 0);
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
gl.enableVertexAttribArray(normalLocation);

gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sphere.indices, gl.STATIC_DRAW);

const viewPosition = [0, 1.2, 7];
const viewMatrix = createLookAtMatrix(viewPosition, [0, 0, 0], [0, 1, 0]);
const perspectiveMatrix = createPerspectiveMatrix(
  45 * Math.PI / 180,
  canvas.width / canvas.height,
  0.1,
  100
);

let sceneRotation = -15 * Math.PI / 180;

function getNumber(id) {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLInputElement)) throw new Error(`Не знайдено керування ${id}.`);
  return Number(element.value);
}

function renderScene() {
  const modelMatrix = createRotationYMatrix(sceneRotation);
  const normalMatrix = createNormalMatrix(modelMatrix);
  const ambient = getNumber("ambient");
  const intensity = getNumber("intensity");
  const lightPosition = [
    getNumber("lightX"),
    getNumber("lightY"),
    getNumber("lightZ")
  ];

  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);

  gl.uniformMatrix4fv(modelLocation, false, modelMatrix);
  gl.uniformMatrix4fv(viewLocation, false, viewMatrix);
  gl.uniformMatrix4fv(perspectiveLocation, false, perspectiveMatrix);
  gl.uniformMatrix3fv(normalMatrixLocation, false, normalMatrix);
  gl.uniform3f(lightPositionLocation, lightPosition[0], lightPosition[1], lightPosition[2]);
  gl.uniform3f(lightColorLocation, intensity, intensity, intensity);
  gl.uniform3f(ambientColorLocation, ambient, ambient, ambient);
  // Повзунки RGB задають окремі компоненти кольору об'єкта.
  gl.uniform3f(
    objectColorLocation,
    getNumber("red"),
    getNumber("green"),
    getNumber("blue")
  );
  gl.uniform3f(viewPositionLocation, viewPosition[0], viewPosition[1], viewPosition[2]);
  gl.uniform1f(shininessLocation, getNumber("shininess"));
  // Передаємо параметри відбиття й затухання у фрагментний шейдер.
  gl.uniform1f(diffuseCoefficientLocation, getNumber("diffuseCoefficient"));
  gl.uniform1f(specularCoefficientLocation, getNumber("specularCoefficient"));
  gl.uniform1f(attenuationLocation, getNumber("attenuation"));

  gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);

  // Маленька жовта сфера показує поточне положення джерела світла в сцені.
  const markerMatrix = createScaleTranslationMatrix(lightPosition, 0.12);
  gl.uniformMatrix4fv(modelLocation, false, markerMatrix);
  gl.uniformMatrix3fv(normalMatrixLocation, false, createNormalMatrix(markerMatrix));
  gl.uniform3f(ambientColorLocation, 1, 1, 1);
  gl.uniform1f(diffuseCoefficientLocation, 0.3);
  gl.uniform1f(specularCoefficientLocation, 0);
  gl.uniform3f(objectColorLocation, 1, 0.85, 0.1);
  gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);
}

document.querySelectorAll(".controls input").forEach((input) => {
  input.addEventListener("input", renderScene);
});

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    sceneRotation -= 5 * Math.PI / 180;
    renderScene();
  } else if (event.key === "ArrowRight") {
    sceneRotation += 5 * Math.PI / 180;
    renderScene();
  }
});

statusMessage.textContent =
  "Сцена готова. Фонгівське освітлення: навколишня, дифузна та дзеркальна складові.";
renderScene();