const canvas = document.getElementById("webgl-canvas");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Не знайдено canvas з ідентифікатором webgl-canvas.");
}

const statusMessage = document.getElementById("status");
if (!(statusMessage instanceof HTMLElement)) {
  throw new Error("Не знайдено елемент status для повідомлень.");
}

const gl = canvas.getContext("webgl");
if (!gl) {
  statusMessage.textContent = "Не вдалося створити WebGL-контекст у цьому браузері.";
  throw new Error("WebGL-контекст недоступний.");
}

// Вершинний шейдер 
const vertexShaderSource = "attribute vec4 aPosition; void main() { gl_Position = aPosition; }";
// Фрагментний шейдер
const fragmentShaderSource = "precision mediump float; void main() { gl_FragColor = vec4(1.0); }";

// Компілюємо шейдери та з'єднуємо їх у програму
const program = createShaderProgram(gl);
gl.useProgram(program);

gl.viewport(0, 0, canvas.width, canvas.height);
gl.clearColor(0.08, 0.12, 0.22, 1.0);
gl.clear(gl.COLOR_BUFFER_BIT);

// Показуємо, що WebGL і базова програма шейдерів готові.
statusMessage.textContent = "WebGL готовий. На наступному етапі додамо геометрію.";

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