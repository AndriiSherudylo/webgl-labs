// Створює та компілює один шейдер потрібного типу.
function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Не вдалося створити шейдер.");
  }
  gl.shaderSource(shader, source); // Передаємо GLSL-код у створений об'єкт шейдера.
  gl.compileShader(shader); // WebGL компілює GLSL-код.
  
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Помилка компіляції шейдера.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

const canvas = document.getElementById("glcanvas"); // Canvas
const statusElement = document.getElementById("status"); // Текстовий елемент
const clearButton = document.getElementById("clearButton"); // Кнопку для очищення
const gl = canvas.getContext("webgl"); // Отримуємо WebGL-контекст для команд малювання.

if (!gl) {
  statusElement.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
} else {
  try {
    const vertexShaderSource = `
      attribute vec2 aPosition;
      void main() {
        gl_Position = vec4(aPosition, 0.0, 1.0);
        gl_PointSize = 12.0; // Розмір точки у пікселях.
      }
    `;
    const fragmentShaderSource = `
      precision mediump float;
      void main() {
        gl_FragColor = vec4(1.0, 0.55, 0.2, 1.0);
      }
    `;

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    const program = gl.createProgram();
    if (!program) { // Чи є програма шейдерів.
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      throw new Error("Не вдалося створити програму шейдерів.");
    }
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program); // З'єднуємо шейдери в одну виконувану програму WebGL.
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { // Чи вдалося з'єднати шейдери.
      const message = gl.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери.";
      gl.deleteProgram(program);
      throw new Error(message);
    }

    const positionLocation = gl.getAttribLocation(program, "aPosition"); // Атрибут координат у вершинному шейдері.
    if (positionLocation < 0) {
      gl.deleteProgram(program);
      throw new Error("Не вдалося знайти атрибут координат точки.");
    }
    const buffer = gl.createBuffer(); // Буфер для координат усіх точок.
    if (!buffer) {
      gl.deleteProgram(program);
      throw new Error("Не вдалося створити буфер вершин.");
    }

    const points = []; // Координати
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.08, 0.12, 0.22, 1.0); // Колір фону
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // Робимо буфер координат активним.
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0); // Кожна позиція складається з двох чисел.
    gl.enableVertexAttribArray(positionLocation); // Дозволяємо вершинному шейдеру читати координати з буфера.

    function drawPoints() { // Очищаємо canvas і перемальовуємо всі збережені точки.
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // `gl.ARRAY_BUFFER` стосуватимуться саме цей буфер
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW); // Передаємо актуальні координати точок у GPU.
      gl.drawArrays(gl.POINTS, 0, points.length / 2);
    }

    canvas.addEventListener("click", function (event) {
      const rect = canvas.getBoundingClientRect(); // Межі canvas відносно вікна браузера.
      const localX = event.clientX - rect.left; // У пікселях
      const localY = event.clientY - rect.top; // У пікселях
      const x = (localX / rect.width) * 2 - 1; // -1 до 1
      const y = 1 - (localY / rect.height) * 2; // -1 до 1
      points.push(x, y); // Нова точка
      drawPoints(); // Перемальовуємо canvas, щоб показати нову точку та зберегти попередні.
      statusElement.textContent = `Створено точок: ${points.length / 2}`; // Показуємо кількість точок, які вже створені.
    });

    clearButton.addEventListener("click", function () {
      points.length = 0;
      drawPoints();
      statusElement.textContent = `Створено точок: ${points.length / 2}`;
    });

    drawPoints();
  } catch (error) { 
    statusElement.textContent = `Помилка WebGL: ${error.message}`;
    console.error(error);
  }
}