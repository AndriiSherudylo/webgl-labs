// Створює WebGL-контекст і налаштовує область малювання
function setupWebGL(canvas) {
  // Отримуємо контекст WebGL з canvas
  const gl = canvas.getContext("webgl");

  if (!gl) {
    return null;
  }

  // Viewport — область малювання в canvas
  gl.viewport(0, 0, canvas.width, canvas.height);

  // Задаємо колір очищення, потім очищаємо колірний буфер цим кольором
  gl.clearColor(0.08, 0.12, 0.22,  1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  return gl;
}

// Вершинний шейдер задає позицію кожної вершини та передає її колір далі
const vertexShaderSource = `
  attribute vec2 aPosition; // Позиція 
  attribute vec3 aColor; // Колір
  varying vec3 vColor; // Зміна кольору між вершинами
  uniform float uAngle; // Кут повороту квадрата в радіанах

  void main() {
    float cosine = cos(uAngle);
    float sine = sin(uAngle);
    vec2 rotatedPosition = vec2(cosine * aPosition.x - sine * aPosition.y, sine * aPosition.x + cosine * aPosition.y); // Повертаємо позицію навколо центра координат (0, 0).
    gl_Position = vec4(rotatedPosition, 0.0, 1.0); // Позиція повернутої вершини: X, Y, Z=0 і W=1.
    vColor = aColor; // Передаємо колір цієї вершини далі.
  }
`;

// Фрагментний шейдер задає колір кожного фрагмента трикутника
const fragmentShaderSource = `
  precision mediump float; // Обираємо середню точність обчислень для чисел із комою.
  varying vec3 vColor; // Отримуємо інтерпольований колір із вершинного шейдера.

  void main() {
    gl_FragColor = vec4(vColor, 1.0); // Виводимо RGB-колір фрагмента.
  }
`;

// Компілюємо GLSL-код шейдера
function createShader(gl, type, source) { //source - це рядок коду шейдера
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Не вдалося створити шейдер.");
  }

  gl.shaderSource(shader, source); // Передача
  gl.compileShader(shader); // Компіляція

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Помилка компіляції шейдера.";
    gl.deleteShader(shader);
    throw new Error(message);
  }

  return shader;
}

// З'єднуємо вершинний і фрагментний шейдери в одну програму WebGL.
function createShaderProgram(gl) {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
  const program = gl.createProgram(); // Об'єкт програми

  if (!program) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    throw new Error("Не вдалося створити програму шейдерів.");
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);

  gl.linkProgram(program); // З'єднуємо шейдери в програму

  gl.deleteShader(vertexShader); // Після з'єднання шейдери можна видалити
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { // Результат з'єднання
    const message = gl.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери.";
    gl.deleteProgram(program);
    throw new Error(message);
  }

  return program;
}

// Передаємо в буфер три позиції та три різні кольори, а тоді малюємо трикутник.
function drawColoredTriangle(gl) {
  const program = createShaderProgram(gl);
  const vertices = new Float32Array([
    -0.35,  0.35, 1.0, 0.25, 0.3,
    -0.35, -0.35, 0.25, 0.85, 0.45,
     0.35, -0.35, 0.25, 0.5, 1.0,
    -0.35,  0.35, 1.0, 0.25, 0.3,
     0.35, -0.35, 0.25, 0.5, 1.0,
     0.35,  0.35, 1.0, 0.8, 0.25,
  ]);
  const buffer = gl.createBuffer(); // Пам'ять для вершин

  if (!buffer) {
    gl.deleteProgram(program);
    throw new Error("Не вдалося створити буфер вершин.");
  }

  const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
  const stride = 5 * bytesPerFloat;

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // Активізує буфер
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW); // Копіюємо дані у буфер
  gl.useProgram(program);

  // Отримуємо індекси атрибутів вершинного шейдера
  const positionLocation = gl.getAttribLocation(program, "aPosition");
  const colorLocation = gl.getAttribLocation(program, "aColor");
  const angleLocation = gl.getUniformLocation(program, "uAngle"); // Знаходимо uniform, через який передаватимемо кут повороту.

  if (positionLocation < 0 || colorLocation < 0) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    throw new Error("Не вдалося знайти атрибути вершинного шейдера.");
  }

  if (angleLocation === null) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    throw new Error("Не вдалося знайти uniform кута повороту.");
  }

  // Покажчики пояснюють, де в буфері WebGL знайти позицію та колір
  gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, stride, 0); // Опис читання даних з буфера: 2 числа на вершину, тип float, не нормалізовані, stride = 5 чисел, початок з 0
  gl.enableVertexAttribArray(positionLocation); // Вмикаємо атрибут позиції

  gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, stride, 2 * bytesPerFloat);
  gl.enableVertexAttribArray(colorLocation);


  function render(time) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(angleLocation, time * 0.001); // Передача кута
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }

  requestAnimationFrame(render); // Перший кадр
}

// Запускаємо налаштування після завантаження сторінки
window.onload = function () {
  // Знаходимо canvas та повідомлення, оголошені в index.htm.
  const canvas = document.getElementById("glcanvas");
  const status = document.getElementById("status");
  const gl = setupWebGL(canvas);

  // Контекст недоступний
  if (!gl) {
    status.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
    return;
  }

  try {
    drawColoredTriangle(gl);
    status.textContent = "Квадрат із двох трикутників обертається навколо центра.";
  } catch (error) {
    status.textContent = `Не вдалося намалювати трикутник: ${error.message}`;
    console.error(error);
  }
};