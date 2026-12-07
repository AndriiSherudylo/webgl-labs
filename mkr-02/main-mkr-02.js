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

// Збірка програми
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

// Чотирикутник = 2 трикутники
function addQuad(vertices, left, bottom, right, top, normal, baseColor) {
  const points = [
    [left, bottom, 0.0, 0.0],
    [right, bottom, 1.0, 0.0],
    [right, top, 1.0, 1.0],
    [left, top, 0.0, 1.0]
  ];

  // Порядок трьох вершин кожного трикутника утворює обидві частини чотирикутника.
  for (const point of [
    points[0], points[1], points[2],
    points[0], points[2], points[3]]) {
    vertices.push(
      point[0],
      point[1],
      point[2],
      point[3],
      normal[0],
      normal[1],
      normal[2],
      baseColor[0],
      baseColor[1],
      baseColor[2]
    );
  }
}

// Літера Ш
function createLetterVertices() {
  const vertices = [];
  const height = 0.68;
  const offsetX = 0.575;
  const offsetY = 0.0;
  const scaleX = 1.25;
  const baseColor = [0.72, 0.82, 1.0];

  addQuad(vertices, (-0.84 + offsetX) * scaleX, -height + offsetY, (-0.75 + offsetX) * scaleX, height + offsetY, [0.0, 0.0, 1.0], baseColor);
  addQuad(vertices, (-0.62 + offsetX) * scaleX, -height + offsetY, (-0.53 + offsetX) * scaleX, height + offsetY, [0.0, 0.0, 1.0], baseColor);
  addQuad(vertices, (-0.40 + offsetX) * scaleX, -height + offsetY, (-0.31 + offsetX) * scaleX, height + offsetY, [0.0, 0.0, 1.0], baseColor);
  addQuad(vertices, (-0.84 + offsetX) * scaleX, -height + offsetY, (-0.31 + offsetX) * scaleX, -0.27 + offsetY, [0.0, 0.0, 1.0], baseColor);

  return new Float32Array(vertices);
}

// Квадратна кольорова текстура в пам'яті
function createProceduralTexture(gl) {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);

  // Генерація текстури з невеликим шумом
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const subtleNoise = ((x * 17 + y * 23) % 11) - 5;

      pixels[index] = 122 + subtleNoise;
      pixels[index + 1] = 158 + subtleNoise;
      pixels[index + 2] = 215 + subtleNoise;
      pixels[index + 3] = 255;
    }
  }

  const texture = gl.createTexture();
  if (!texture) {
    throw new Error("Не вдалося створити текстуру.");
  }

  // Завантаження даних текстури в GPU
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    size,
    size,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  return texture;
}

const canvas = document.getElementById("glcanvas");
const statusElement = document.getElementById("status");

if (!(canvas instanceof HTMLCanvasElement) || !statusElement) {
  throw new Error("Не знайдено canvas або елемент статусу.");
}

const gl = canvas.getContext("webgl");

if (!gl) {
  statusElement.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
} else {
  try {
    // Шейдери
    const vertexShaderSource = `
      attribute vec2 aPosition;
      attribute vec2 aTexCoord;
      attribute vec3 aNormal;
      attribute vec3 aBaseColor;

      varying vec2 vTexCoord;
      varying vec3 vNormal;
      varying vec3 vCoords;
      varying vec3 vBaseColor;

      void main() {
        gl_Position = vec4(aPosition, 0.0, 1.0);
        vTexCoord = aTexCoord;
        vNormal = aNormal;
        vCoords = vec3(aPosition, 0.0);
        vBaseColor = aBaseColor;
      }
    `;

    // Точкове освітлення до фрагментів літери
    const fragmentShaderSource = `
      precision mediump float;

      uniform sampler2D uTexture;
      uniform vec3 uLightColor;
      uniform vec3 uLightPosition;
      uniform vec3 uAmbientLight;

      varying vec2 vTexCoord;
      varying vec3 vNormal;
      varying vec3 vCoords;
      varying vec3 vBaseColor;

      void main() {
        vec4 textureColor = texture2D(uTexture, vTexCoord);
        vec3 normal = normalize(vNormal);
        vec3 lightDirection = normalize(vec3(uLightPosition.xy - vCoords.xy, 0.65));
        float nDotL = max(dot(lightDirection, normal), 0.0);
        vec3 diffuse = uLightColor * vBaseColor * nDotL;
        vec3 ambient = uAmbientLight * vBaseColor;
        vec3 textureAndLighting = textureColor.rgb * 0.12 + (diffuse + ambient);
        gl_FragColor = vec4(textureAndLighting, 1.0);
      }
    `;

    const program = createShaderProgram(gl, vertexShaderSource, fragmentShaderSource);
    const vertices = createLetterVertices();
    const buffer = gl.createBuffer();

    if (!buffer) {
      gl.deleteProgram(program);
      throw new Error("Не вдалося створити буфер вершин.");
    }

    // Отримання атрибутів та uniform-параметрів шейдера
    const positionLocation = gl.getAttribLocation(program, "aPosition");
    const texCoordLocation = gl.getAttribLocation(program, "aTexCoord");
    const normalLocation = gl.getAttribLocation(program, "aNormal");
    const baseColorLocation = gl.getAttribLocation(program, "aBaseColor");
    const textureLocation = gl.getUniformLocation(program, "uTexture");
    const lightColorLocation = gl.getUniformLocation(program, "uLightColor");
    const lightPositionLocation = gl.getUniformLocation(program, "uLightPosition");
    const ambientLightLocation = gl.getUniformLocation(program, "uAmbientLight");

    if (
      positionLocation < 0
      || texCoordLocation < 0
      || normalLocation < 0
      || baseColorLocation < 0
      || textureLocation === null
      || lightColorLocation === null
      || lightPositionLocation === null
      || ambientLightLocation === null
    ) {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      throw new Error("Не вдалося знайти атрибут або uniform-параметр шейдера.");
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.035, 0.067, 0.12, 1.0);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const texture = createProceduralTexture(gl);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(textureLocation, 0);
    gl.uniform3f(lightColorLocation, 1.0, 1.0, 1.0);
    gl.uniform3f(lightPositionLocation, -0.85, 0.75, 1.0);
    gl.uniform3f(ambientLightLocation, 0.22, 0.22, 0.22);

    const bytesPerFloat = Float32Array.BYTES_PER_ELEMENT;
    const stride = 10 * bytesPerFloat;

    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, stride, 2 * bytesPerFloat);
    gl.enableVertexAttribArray(texCoordLocation);
    gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, stride, 4 * bytesPerFloat);
    gl.enableVertexAttribArray(normalLocation);
    gl.vertexAttribPointer(baseColorLocation, 3, gl.FLOAT, false, stride, 7 * bytesPerFloat);
    gl.enableVertexAttribArray(baseColorLocation);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 10);
    statusElement.textContent =
      "Літера Ш намальована текстурою з ламбертовим освітленням.";
  } catch (error) {
    statusElement.textContent = `Помилка WebGL: ${error.message}`;
    console.error(error);
  }
}