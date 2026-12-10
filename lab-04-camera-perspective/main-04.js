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

  statusMessage.textContent = "WebGL готовий. Наступним етапом додамо ящик.";
  return gl;
}

const gl = initGL();