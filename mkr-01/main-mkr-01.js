// Збірка шейдера
function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Не вдалося створити шейдер.");
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Помилка компіляції шейдера.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

// Збірка програми з шейдерів
function createShaderProgram(gl, vertexSource, fragmentSource) {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();

  if (!program) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    throw new Error("Не вдалося створити програму шейдерів.");
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Не вдалося з'єднати шейдери.";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

// Чотирикутник = два трикутники
function addQuad(vertices, first, second, third, fourth, color) {
  for (const point of [first, second, third, first, third, fourth]) {
    vertices.push(point[0], point[1], color[0], color[1], color[2]);
  }
}

// Прямокутна частина літери за координатами
function addRectangle(vertices, left, bottom, right, top, color) {
  addQuad(
    vertices,
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
    color
  );
}

// Товста лінія
function addBar(vertices, start, end, thickness, color) {
  const deltaX = end[0] - start[0];
  const deltaY = end[1] - start[1];
  const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  const offsetX = (-deltaY / length) * thickness / 2;
  const offsetY = (deltaX / length) * thickness / 2;

  addQuad(
    vertices,
    [start[0] + offsetX, start[1] + offsetY],
    [end[0] + offsetX, end[1] + offsetY],
    [end[0] - offsetX, end[1] - offsetY],
    [start[0] - offsetX, start[1] - offsetY],
    color
  );
}

// Усі літери
function createInitialsVertices() {
  const height = 0.36;
  const shVertices = [];

  // Ш
  addRectangle(shVertices, -0.84, -height, -0.75, height, [0.25, 0.85, 1.0]);
  addRectangle(shVertices, -0.62, -height, -0.53, height, [0.45, 0.62, 1.0]);
  addRectangle(shVertices, -0.40, -height, -0.31, height, [0.68, 0.48, 1.0]);
  addRectangle(shVertices, -0.84, -height, -0.31, -0.27, [0.38, 0.68, 1.0]);

  // А
  const aVertices = [];
  addBar(aVertices, [-0.20, -height], [0.02, height], 0.095, [1.0, 0.36, 0.58]);
  addBar(aVertices, [0.02, height], [0.24, -height], 0.095, [1.0, 0.64, 0.30]);
  addBar(aVertices, [-0.13, -0.08], [0.17, -0.08], 0.075, [1.0, 0.82, 0.35]);

  // О
  const oVertices = [];
  const outerRing = [
    [0.36, 0.25], [0.44, height], [0.76, height], [0.84, 0.25],
    [0.84, -0.25], [0.76, -height], [0.44, -height], [0.36, -0.25]
  ];
  const innerRing = [
    [0.48, 0.21], [0.52, 0.25], [0.68, 0.25], [0.72, 0.21],
    [0.72, -0.21], [0.68, -0.25], [0.52, -0.25], [0.48, -0.21]
  ];
  const ringColors = [
    [0.25, 0.92, 0.72],
    [0.25, 0.78, 1.0],
    [0.39, 0.58, 1.0],
    [0.62, 0.48, 1.0]
  ];

  for (let index = 0; index < outerRing.length; index += 1) {
    const nextIndex = (index + 1) % outerRing.length;
    addQuad(
      oVertices,
      outerRing[index],
      outerRing[nextIndex],
      innerRing[nextIndex],
      innerRing[index],
      ringColors[index % ringColors.length]
    );
  }

  return [
    { vertices: new Float32Array(shVertices), center: [-0.575, 0], direction: 1, speed: 0.00045 },
    { vertices: new Float32Array(aVertices), center: [0.02, 0], direction: -1, speed: 0.0007 },
    { vertices: new Float32Array(oVertices), center: [0.60, 0], direction: 1, speed: 0.00095 }
  ];
}

const canvas = document.getElementById("glcanvas");
const statusElement = document.getElementById("status");

if (!(canvas instanceof HTMLCanvasElement) || !statusElement) {
  throw new Error("Не знайдено canvas або елемент повідомлення.");
}

const gl = canvas.getContext("webgl");

if (!gl) {
  statusElement.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
} else {
  try {
    // Шейдери
    const vertexShaderSource = `
      attribute vec2 aPosition;
      attribute vec3 aColor;
      uniform float uAspect;
      uniform float uAngle;
      uniform float uScale;
      uniform vec2 uCenter;
      varying vec3 vColor;

      void main() {
        vec2 position = (aPosition - uCenter) * uScale;
        position.x *= uAspect;
        float cosine = cos(uAngle);
        float sine = sin(uAngle);
        vec2 rotatedPosition = vec2(
          cosine * position.x - sine * position.y,
          sine * position.x + cosine * position.y
        );
        gl_Position = vec4(
          rotatedPosition.x / uAspect + uCenter.x,
          rotatedPosition.y + uCenter.y,
          0.0,
          1.0
        );
        vColor = aColor;
      }
    `;

    const fragmentShaderSource = `
      precision mediump float;
      varying vec3 vColor;

      void main() {
        gl_FragColor = vec4(vColor, 1.0);
      }
    `;

    // Створення програми шейдерів та буфера вершин
    const program = createShaderProgram(gl, vertexShaderSource, fragmentShaderSource);
    const letters = createInitialsVertices();
    const vertexCount = letters.reduce((total, letter) => total + letter.vertices.length, 0);
    const vertices = new Float32Array(vertexCount);
    let vertexOffset = 0;

    for (const letter of letters) {
      letter.first = vertexOffset / 5;
      letter.count = letter.vertices.length / 5;
      vertices.set(letter.vertices, vertexOffset);
      vertexOffset += letter.vertices.length;
    }

    const buffer = gl.createBuffer();

    if (!buffer) {
      gl.deleteProgram(program);
      throw new Error("Не вдалося створити буфер вершин.");
    }

    // Отримання атрибутів і uniform-параметрів шейдера
    const positionLocation = gl.getAttribLocation(program, "aPosition");
    const colorLocation = gl.getAttribLocation(program, "aColor");
    const aspectLocation = gl.getUniformLocation(program, "uAspect");
    const angleLocation = gl.getUniformLocation(program, "uAngle");
    const scaleLocation = gl.getUniformLocation(program, "uScale");
    const centerLocation = gl.getUniformLocation(program, "uCenter");

    if (
      positionLocation < 0
      || colorLocation < 0
      || aspectLocation === null
      || angleLocation === null
      || scaleLocation === null
      || centerLocation === null
    ) {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      throw new Error("Не вдалося знайти атрибути або uniform-параметри шейдера.");
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.025, 0.045, 0.12, 1.0);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
    const stride = 5 * bytesPerFloat;
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, stride, 2 * bytesPerFloat);
    gl.enableVertexAttribArray(colorLocation);
    gl.uniform1f(aspectLocation, canvas.width / canvas.height);

    // Центр, напрямок і швидкість обертання літер
    let animationStartTime = null;

    function render(time) {
      if (animationStartTime === null) {
        animationStartTime = time;
      }

      const elapsedTime = time - animationStartTime;
      gl.clear(gl.COLOR_BUFFER_BIT);

      for (const letter of letters) {
        gl.uniform2f(centerLocation, letter.center[0], letter.center[1]);
        gl.uniform1f(angleLocation, elapsedTime * letter.speed * letter.direction);
        gl.uniform1f(scaleLocation, 0.6);
        gl.drawArrays(gl.TRIANGLES, letter.first, letter.count);
      }

      requestAnimationFrame(render);
    }

    statusElement.textContent = "Кожна літера обертається окремо: «А» — у протилежний бік.";
    requestAnimationFrame(render);
  } catch (error) {
    statusElement.textContent = `Помилка WebGL: ${error.message}`;
    console.error(error);
  }
}