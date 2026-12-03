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
const clearButton = document.getElementById("clearButton"); // Кнопка для очищення
const colorPicker = document.getElementById("colorPicker"); // Елемент для вибору кольору 
const pointsModeButton = document.getElementById("pointsModeButton"); // Малювання точок
const trianglesModeButton = document.getElementById("trianglesModeButton"); // Малювання трикутників
const gl = canvas.getContext("webgl"); // Отримуємо WebGL-контекст для команд малювання.

if (!gl) {
  statusElement.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
} else {
  try {
    const vertexShaderSource = `
      attribute vec2 aPosition;
      attribute vec3 aColor; // RGB-колір кожної вершини з буфера
      varying vec3 vColor;
      void main() {
        gl_Position = vec4(aPosition, 0.0, 1.0);
        gl_PointSize = 12.0; // Розмір точки у пікселях.
        vColor = aColor;
      }
    `;
    const fragmentShaderSource = `
      precision mediump float;
      varying vec3 vColor; // Колір точки, який передаємо з вершинного шейдера
      void main() {
        gl_FragColor = vec4(vColor, 1.0); // Отриманий RGB-колір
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
    const colorLocation = gl.getAttribLocation(program, "aColor"); // Атрибут кольору у вершинному шейдері.
    if (positionLocation < 0) { // Чи є атрибут координат
      gl.deleteProgram(program);
      throw new Error("Не вдалося знайти атрибут координат точки.");
    }
    if (colorLocation < 0) { // Чи є атрибут кольору
      gl.deleteProgram(program);
      throw new Error("Не вдалося знайти атрибут кольору точки.");
    }

    const buffer = gl.createBuffer(); // Буфер для координат усіх точок.
    if (!buffer) { // Чи є буфер
      gl.deleteProgram(program);
      throw new Error("Не вдалося створити буфер вершин.");
    }

    const points = []; // Координати
    const triangleVertices = []; // Вершини трикутників
    let drawingMode = "points"; // Режим дефолту - точки
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.08, 0.12, 0.22, 1.0); // Колір фону
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // Робимо буфер координат активним.

    const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
    const stride = 5 * bytesPerFloat; // X, Y, R, G, B

    // Читання X, Y, R, G, B
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, stride, 0); // Координати
    gl.enableVertexAttribArray(positionLocation); // Дозволяємо вершинному шейдеру читати координати з буфера
    gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, stride, 2 * bytesPerFloat); // RGB
    gl.enableVertexAttribArray(colorLocation); // Дозволяємо вершинному шейдеру читати RGB-кольори з буфера.

    function drawPoints() { // Очищаємо canvas і перемальовуємо всі збережені точки.
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // `gl.ARRAY_BUFFER` стосуватимуться саме цей буфер

      // Об'єднуємо точки й вершини трикутників, щоб завантажити всі фігури в один буфер.
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points.concat(triangleVertices)), gl.DYNAMIC_DRAW); // Передаємо актуальні координати точок у GPU
      const pointCount = points.length / 5; // Кількість точок
      const triangleVertexCount = triangleVertices.length / 5; // Кількість вершин трикутників
      const completeTriangleVertexCount = Math.floor(triangleVertexCount / 3) * 3; // Кількість вершин повних трикутників
      if (pointCount > 0) {
        gl.drawArrays(gl.POINTS, 0, pointCount); // Малюємо точки
      }
      if (completeTriangleVertexCount > 0) {
        gl.drawArrays(gl.TRIANGLES, pointCount, completeTriangleVertexCount); // Малюємо трикутники
      }
    }

    function updateStatus() {
      const modeName = drawingMode === "points" ? "точки" : "трикутники";
      const pointCount = points.length / 5;
      const triangleCount = Math.floor(triangleVertices.length / 15);
      const pendingVertexCount = triangleVertices.length / 5 % 3; // К-сть вершин без трикутника
      statusElement.textContent = `Режим: ${modeName}; точок: ${pointCount}; трикутників: ${triangleCount}; вершин наступного трикутника: ${pendingVertexCount}/3`;
    }

    pointsModeButton.addEventListener("click", function () {
      drawingMode = "points"; // Мод
      pointsModeButton.setAttribute("aria-pressed", "true");
      trianglesModeButton.setAttribute("aria-pressed", "false");
      updateStatus(); // Оновлюємо повідомлення
    });

    trianglesModeButton.addEventListener("click", function () {
      drawingMode = "triangles"; // Мод
      trianglesModeButton.setAttribute("aria-pressed", "true");
      pointsModeButton.setAttribute("aria-pressed", "false");
      updateStatus(); // Оновлюємо повідомлення
    });

    canvas.addEventListener("click", function (event) {
      const rect = canvas.getBoundingClientRect(); // Межі canvas відносно вікна браузера.
      const localX = event.clientX - rect.left; // У пікселях
      const localY = event.clientY - rect.top; // У пікселях
      const x = (localX / rect.width) * 2 - 1; // -1 до 1
      const y = 1 - (localY / rect.height) * 2; // -1 до 1

      const red = parseInt(colorPicker.value.slice(1, 3), 16) / 255; // 0 до 1
      const green = parseInt(colorPicker.value.slice(3, 5), 16) / 255; // 0 до 1
      const blue = parseInt(colorPicker.value.slice(5, 7), 16) / 255; // 0 до 1

      if (drawingMode === "points") { // Мод
        points.push(x, y, red, green, blue); // Нова точка
      } else { // Мод
        triangleVertices.push(x, y, red, green, blue); // Нова вершина
      }
      drawPoints(); // Перемальовуємо canvas, щоб показати нову точку та зберегти попередні.
      updateStatus(); // Оновлюємо повідомлення
    });

    clearButton.addEventListener("click", function () {
      points.length = 0; // Видаляємо всі точки
      triangleVertices.length = 0; // Видаляємо всі вершини
      drawPoints();
      updateStatus(); // Оновлюємо повідомлення
    });

    drawPoints();
  } catch (error) { 
    statusElement.textContent = `Помилка WebGL: ${error.message}`;
    console.error(error);
  }
}