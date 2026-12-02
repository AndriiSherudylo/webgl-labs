// Створює та компілює один шейдер потрібного типу.
function createShader(gl, type, source) { // Приймаємо WebGL-контекст, тип шейдера та його GLSL-код.
  const shader = gl.createShader(type); // Створюємо об'єкт шейдера у WebGL.
  if (!shader) { // Перевіряємо, чи вдалося створити об'єкт шейдера.
    throw new Error("Не вдалося створити шейдер."); // Зупиняємо запуск із поясненням причини.
  } // Завершуємо перевірку створення шейдера.
  gl.shaderSource(shader, source); // Передаємо GLSL-код у створений об'єкт шейдера.
  gl.compileShader(shader); // Просимо WebGL скомпілювати GLSL-код.
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { // Перевіряємо результат компіляції.
    const message = gl.getShaderInfoLog(shader) || "Помилка компіляції шейдера."; // Отримуємо діагностику компілятора.
    gl.deleteShader(shader); // Видаляємо шейдер, який не вдалося скомпілювати.
    throw new Error(message); // Показуємо повідомлення про помилку виклику.
  } // Завершуємо перевірку компіляції.
  return shader; // Повертаємо скомпільований шейдер.
} // Завершуємо функцію створення шейдера.

const canvas = document.getElementById("glcanvas"); // Знаходимо canvas, у якому WebGL малюватиме точки.
const status = document.getElementById("status"); // Знаходимо текстовий елемент для повідомлень користувачу.
const gl = canvas.getContext("webgl"); // Отримуємо WebGL-контекст для команд малювання.

if (!gl) { // Перевіряємо, чи браузер зміг надати WebGL-контекст.
  status.textContent = "Не вдалося створити WebGL-контекст у цьому браузері."; // Пояснюємо, чому малювання недоступне.
} else { // Продовжуємо налаштування, якщо WebGL-контекст створено.
  try { // Перехоплюємо помилки ініціалізації та показуємо їх на сторінці.
    const vertexShaderSource = ` // Починаємо GLSL-код вершинного шейдера.
      attribute vec2 aPosition; // Отримуємо координати X та Y кожної точки.
      void main() { // Починаємо обчислення позиції вершини.
        gl_Position = vec4(aPosition, 0.0, 1.0); // Перетворюємо координати точки у позицію WebGL.
        gl_PointSize = 12.0; // Задаємо видимий розмір кожної точки у пікселях.
      } // Завершуємо вершинний шейдер.
    `; // Завершуємо GLSL-код вершинного шейдера.
    const fragmentShaderSource = ` // Починаємо GLSL-код фрагментного шейдера.
      precision mediump float; // Вибираємо середню точність обчислень кольору.
      void main() { // Починаємо визначення кольору точки.
        gl_FragColor = vec4(1.0, 0.55, 0.2, 1.0); // Задаємо помаранчевий колір точки з повною непрозорістю.
      } // Завершуємо фрагментний шейдер.
    `; // Завершуємо GLSL-код фрагментного шейдера.

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource); // Створюємо вершинний шейдер.
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource); // Створюємо фрагментний шейдер.
    const program = gl.createProgram(); // Створюємо програму, яка поєднає два шейдери.
    if (!program) { // Перевіряємо, чи вдалося створити програму шейдерів.
      gl.deleteShader(vertexShader); // Звільняємо вершинний шейдер перед виходом із помилкою.
      gl.deleteShader(fragmentShader); // Звільняємо фрагментний шейдер перед виходом із помилкою.
      throw new Error("Не вдалося створити програму шейдерів."); // Повідомляємо причину невдалого запуску.
    } // Завершуємо перевірку створення програми.
    gl.attachShader(program, vertexShader); // Додаємо вершинний шейдер до програми.
    gl.attachShader(program, fragmentShader); // Додаємо фрагментний шейдер до програми.
    gl.linkProgram(program); // З'єднуємо шейдери в одну виконувану програму WebGL.
    gl.deleteShader(vertexShader); // Видаляємо об'єкт вершинного шейдера після з'єднання.
    gl.deleteShader(fragmentShader); // Видаляємо об'єкт фрагментного шейдера після з'єднання.
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { // Перевіряємо, чи вдалося з'єднати шейдери.
      const message = gl.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери."; // Отримуємо повідомлення про помилку з'єднання.
      gl.deleteProgram(program); // Видаляємо програму, яку не вдалося з'єднати.
      throw new Error(message); // Показуємо причину невдалого з'єднання.
    } // Завершуємо перевірку з'єднання шейдерів.

    const positionLocation = gl.getAttribLocation(program, "aPosition"); // Знаходимо атрибут координат у вершинному шейдері.
    if (positionLocation < 0) { // Перевіряємо, чи WebGL знайшов атрибут координат.
      gl.deleteProgram(program); // Видаляємо програму, якщо атрибут недоступний.
      throw new Error("Не вдалося знайти атрибут координат точки."); // Пояснюємо, чому продовжити малювання неможливо.
    } // Завершуємо перевірку атрибута координат.
    const buffer = gl.createBuffer(); // Створюємо буфер для координат усіх точок.
    if (!buffer) { // Перевіряємо, чи вдалося створити буфер вершин.
      gl.deleteProgram(program); // Видаляємо програму, якщо буфер недоступний.
      throw new Error("Не вдалося створити буфер вершин."); // Пояснюємо причину невдалого запуску.
    } // Завершуємо перевірку буфера.

    const points = []; // Зберігаємо координати точок парами: X, потім Y.
    gl.viewport(0, 0, canvas.width, canvas.height); // Узгоджуємо область малювання з розміром canvas у WebGL.
    gl.clearColor(0.08, 0.12, 0.22, 1.0); // Задаємо темний колір фону полотна.
    gl.useProgram(program); // Вибираємо програму шейдерів для наступних команд малювання.
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // Робимо буфер координат активним.
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0); // Пояснюємо, що кожна позиція складається з двох чисел.
    gl.enableVertexAttribArray(positionLocation); // Дозволяємо вершинному шейдеру читати координати з буфера.

    function drawPoints() { // Очищаємо canvas і перемальовуємо всі збережені точки.
      gl.clear(gl.COLOR_BUFFER_BIT); // Очищаємо попереднє зображення кольором фону.
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); // Повторно вибираємо буфер перед оновленням координат.
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW); // Передаємо актуальні координати точок у GPU.
      gl.drawArrays(gl.POINTS, 0, points.length / 2); // Малюємо всі пари координат як окремі точки.
    } // Завершуємо функцію перемальовування точок.

    canvas.addEventListener("click", function (event) { // Реагуємо на кожен клік користувача по canvas.
      const rect = canvas.getBoundingClientRect(); // Отримуємо межі canvas відносно вікна браузера.
      const localX = event.clientX - rect.left; // Перетворюємо координату X кліка на відстань від лівого краю canvas.
      const localY = event.clientY - rect.top; // Перетворюємо координату Y кліка на відстань від верхнього краю canvas.
      const x = (localX / rect.width) * 2 - 1; // Переводимо горизонтальну координату в діапазон WebGL від -1 до 1.
      const y = 1 - (localY / rect.height) * 2; // Переводимо вертикальну координату в WebGL та враховуємо напрямок осі Y.
      points.push(x, y); // Додаємо нову позицію в кінець масиву координат.
      drawPoints(); // Перемальовуємо canvas, щоб показати нову точку та зберегти попередні.
      status.textContent = `Створено точок: ${points.length / 2}`; // Показуємо кількість точок, які вже створені.
    }); // Завершуємо обробник кліку миші.

    drawPoints(); // Очищаємо canvas і показуємо початковий порожній кадр.
  } catch (error) { // Обробляємо помилки під час налаштування WebGL.
    status.textContent = `Помилка WebGL: ${error.message}`; // Показуємо текст помилки на сторінці.
    console.error(error); // Зберігаємо докладну інформацію про помилку в консолі браузера.
  } // Завершуємо обробку помилок ініціалізації.
} // Завершуємо перевірку наявності WebGL.