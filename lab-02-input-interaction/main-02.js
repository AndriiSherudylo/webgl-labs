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
const circlesModeButton = document.getElementById("circlesModeButton"); // Малювання кіл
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
    const circleVertices = []; // Центри та контури всіх кіл
    const circleRanges = []; // Початкова вершина й кількість вершин кожного кола
    const drawOrder = []; // Порядок створення фігур
    let drawingMode = "points"; // Режим дефолту - точки
    let pendingCircleCenter = null; // Тимчасово зберігаємо перший клік у режимі кола до вибору радіуса.
    let pendingCirclePointOffset = -1; // Позиція тимчасового центра
    let pendingCircleOrderIndex = -1; // Позиція тимчасового центра в порядку малювання для видалення після завершення кола.
    const circleSegments = 32; // Кількість відрізків в колі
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

    function recordDrawCommand(type, first, count, allowMerge = true) {
      const previousCommand = drawOrder[drawOrder.length - 1]; // Отримуємо останню команду, щоб перевірити можливість об'єднання.
      if (type !== "circle" && 
        allowMerge && 
        previousCommand && 
        previousCommand.type === type && 
        previousCommand.mergeable && 
        previousCommand.first + previousCommand.count === first) { // Об'єднуємо лише суміжні діапазони точок чи трикутників одного типу
        previousCommand.count += count; // Розширюємо останню команду на нові сусідні вершини.
        return;
      }
      drawOrder.push({ type: type, first: first, count: count, mergeable: allowMerge }); // Додаємо команду в тому місці, де створено відповідну фігуру.
    }

    function drawPoints() { // Очищаємо canvas і перемальовуємо всі збережені точки.
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // `gl.ARRAY_BUFFER` стосуватимуться саме цей буфер

      // Об'єднуємо точки й вершини трикутників, щоб завантажити всі фігури в один буфер.
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points.concat(triangleVertices, circleVertices)), gl.DYNAMIC_DRAW); // Передаємо актуальні координати точок у GPU
      const pointCount = points.length / 5; // Кількість точок
      const triangleVertexCount = triangleVertices.length / 5; // Кількість вершин трикутників
      const completeTriangleVertexCount = Math.floor(triangleVertexCount / 3) * 3; // Кількість вершин повних трикутників
      const circleVertexOffset = pointCount + triangleVertexCount; // Глобальний індекс першої вершини кіл після точок і трикутників.
      
      for (const drawCommand of drawOrder) { // Порядок
        if (drawCommand.type === "point") { // Точки
          gl.drawArrays(gl.POINTS, drawCommand.first, drawCommand.count); // Малюємо точки
        } else if (drawCommand.type === "triangle" 
          && drawCommand.first + drawCommand.count <= completeTriangleVertexCount) { // Повні трикутники
          gl.drawArrays(gl.TRIANGLES, pointCount + drawCommand.first, drawCommand.count); // Малюємо трикутники
        } else if (drawCommand.type === "circle") { // Коло
          gl.drawArrays(gl.TRIANGLE_FAN, circleVertexOffset + drawCommand.first, drawCommand.count);
        }
      }
    }

    function updateStatus() {
      const modeName = drawingMode === "points" ? "точки" : drawingMode === "triangles" ? "трикутники" : "кола";
      const pointCount = points.length / 5 - (pendingCircleCenter === null ? 0 : 1); // Не рахуємо тимчасовий центр кола як окрему готову точку
      const triangleCount = Math.floor(triangleVertices.length / 15);
      const pendingVertexCount = triangleVertices.length / 5 % 3; // К-сть вершин без трикутника
      const pendingCircleMessage = pendingCircleCenter === null ? "" : "; очікується другий клік для визначення радіуса"; // Програма чекає на другий клік кола
      statusElement.textContent = `Режим: ${modeName}; точок: ${pointCount}; трикутників: ${triangleCount}; кіл: ${circleRanges.length}; вершин наступного трикутника: ${pendingVertexCount}/3${pendingCircleMessage}`; // Показуємо режим і лічильники на сторінці.
    }

    pointsModeButton.addEventListener("click", function () {
      drawingMode = "points"; // Мод
      pointsModeButton.setAttribute("aria-pressed", "true");
      trianglesModeButton.setAttribute("aria-pressed", "false");
      circlesModeButton.setAttribute("aria-pressed", "false");
      updateStatus(); // Оновлюємо повідомлення
    });

    trianglesModeButton.addEventListener("click", function () {
      drawingMode = "triangles"; // Мод
      trianglesModeButton.setAttribute("aria-pressed", "true");
      pointsModeButton.setAttribute("aria-pressed", "false");
      circlesModeButton.setAttribute("aria-pressed", "false");
      updateStatus(); // Оновлюємо повідомлення
    });

    circlesModeButton.addEventListener("click", function () {
      drawingMode = "circles";
      circlesModeButton.setAttribute("aria-pressed", "true");
      pointsModeButton.setAttribute("aria-pressed", "false");
      trianglesModeButton.setAttribute("aria-pressed", "false");
      updateStatus();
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
        const firstPointVertex = points.length / 5; // Індекс нової точки в масиві точок
        points.push(x, y, red, green, blue); // Нова точка
        recordDrawCommand("point", firstPointVertex, 1); // Порядок
      } else {
        if (drawingMode === "triangles") { // Мод
          const nextTriangleVertex = triangleVertices.length / 5; // Індекс нової вершини
          triangleVertices.push(x, y, red, green, blue); // Нова вершина
          if (triangleVertices.length / 5 % 3 === 0) { // Повний трикутник
            recordDrawCommand("triangle", nextTriangleVertex - 2, 3); // Порядок
          }
        } else if (pendingCircleCenter === null) { // Мод
          pendingCircleCenter = { x: x, y: y, localX: localX, localY: localY, red: red, green: green, blue: blue }; // Дані кола
          pendingCirclePointOffset = points.length; // Позиція тимчасового центра
          pendingCircleOrderIndex = drawOrder.length; // Місце тимчасової точки
          points.push(x, y, red, green, blue); // Тимчасовий центр це точка
          recordDrawCommand("point", pendingCirclePointOffset / 5, 1, false); // Малюємо тимчасовий центр окремо, не об'єднуючи його з іншими точками.
        } else { // Центр уже задано
          points.splice(pendingCirclePointOffset, 5); // Тимчасовий центр вже не точка
          drawOrder.splice(pendingCircleOrderIndex, 1); // Видаляємо тимчасову точку з порядку малювання перед додаванням готового кола.
          for (const drawCommand of drawOrder) { // Зсунуті індекси після видалення центра
            if (drawCommand.type === "point" && drawCommand.first > pendingCirclePointOffset / 5) { // Точки після тимчасового центра
              drawCommand.first -= 1; // Вершину вилучено з масиву точок  
            }
          }
          const pixelRadiusX = localX - pendingCircleCenter.localX; // Горизонтальна відстань центр -> другий кліка в пікселях
          const pixelRadiusY = localY - pendingCircleCenter.localY; // Вертикальна відстань центр -> другий кліка в пікселях
          const pixelRadius = Math.sqrt(pixelRadiusX * pixelRadiusX + pixelRadiusY * pixelRadiusY); // Радіус у пікселях
          const radiusX = (pixelRadius / rect.width) * 2; // Горизонтальна відстань центр -> другий кліка в -1 до 1
          const radiusY = (pixelRadius / rect.height) * 2; // Вертикальна відстань центр -> другий кліка в -1 до 1
          const circleFirstVertex = circleVertices.length / 5; // Початок нової послідовності вершин кола

          circleVertices.push(
            pendingCircleCenter.x, 
            pendingCircleCenter.y, 
            pendingCircleCenter.red, 
            pendingCircleCenter.green, 
            pendingCircleCenter.blue); // Центральна вершина віяла з кольором
          for (let segment = 0; segment <= circleSegments; segment += 1) { // Створюємо точки контуру
            const angle = (segment / circleSegments) * Math.PI * 2;
            const circleX = pendingCircleCenter.x + Math.cos(angle) * radiusX; // X
            const circleY = pendingCircleCenter.y + Math.sin(angle) * radiusY; // Y
            circleVertices.push(
              circleX, 
              circleY, 
              pendingCircleCenter.red, 
              pendingCircleCenter.green, 
              pendingCircleCenter.blue); // Додаємо вершину
          }
          circleRanges.push({ first: circleFirstVertex, count: circleSegments + 2 });
          recordDrawCommand("circle", circleFirstVertex, circleSegments + 2, false); // Додаємо готове коло поверх фігур, створених до другого кліку.
          pendingCircleCenter = null; // Поточне коло завершене
          pendingCirclePointOffset = -1; // Скидаємо індекс тимчасової точки центра
          pendingCircleOrderIndex = -1; // Скидаємо індекс тимчасової точки в порядку малювання.
        }
      }
      drawPoints(); // Перемальовуємо canvas, щоб показати нову точку та зберегти попередні.
      updateStatus(); // Оновлюємо повідомлення
    });

    clearButton.addEventListener("click", function () {
      points.length = 0; // Видаляємо всі точки
      triangleVertices.length = 0; // Видаляємо всі вершини
      circleVertices.length = 0; // Видаляємо центри та контури
      circleRanges.length = 0; // Видаляємо діапазони кіл
      drawOrder.length = 0; // Видаляємо порядок фігур
      pendingCircleCenter = null; // Скасовуємо незавершене коло
      pendingCirclePointOffset = -1; // Скидаємо індекс тимчасового центра після очищення.
      pendingCircleOrderIndex = -1; // Скидаємо індекс тимчасового центра в порядку малювання після очищення
      drawPoints();
      updateStatus(); // Оновлюємо повідомлення
    });

    drawPoints();
  } catch (error) { 
    statusElement.textContent = `Помилка WebGL: ${error.message}`;
    console.error(error);
  }
}