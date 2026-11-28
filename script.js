
const audioInput = document.getElementById("audio");
const imageInput = document.getElementById("images");
const musicInput = document.getElementById("music");
const formatInput = document.getElementById("format");
const effectsInput = document.getElementById("effects");
const imageList = document.getElementById("imageList");
const preview = document.getElementById("preview");
const statusText = document.getElementById("status");
const generateButton = document.getElementById("generate");

let narration = null;
let music = null;
let images = [];
let duration = 0;
let generating = false;
let previewCanvas = null;

function status(message) {
  statusText.textContent = message;
}

// Cargar narración
audioInput.addEventListener("change", () => {
  const file = audioInput.files[0];
  if (!file) return;

  if (narration) URL.revokeObjectURL(narration.url);

  narration = {
    file,
    url: URL.createObjectURL(file)
  };

  const audio = new Audio(narration.url);

  audio.addEventListener("loadedmetadata", () => {
    duration = audio.duration;

    if (!Number.isFinite(duration)) {
      status("No se pudo calcular la duración del audio.");
      return;
    }

    document.getElementById("audioInfo").textContent =
      "Narración: " + file.name +
      " | Duración: " + formatTime(duration);

    updateStatus();
  });

  audio.addEventListener("error", () => {
    status("No se pudo leer la narración.");
  });
});

// Cargar imágenes
imageInput.addEventListener("change", () => {
  images.forEach(item => URL.revokeObjectURL(item.url));
  images = [];

  const files = Array.from(imageInput.files)
    .filter(file => file.type.startsWith("image/"));

  files.forEach(file => {
    images.push({
      file,
      url: URL.createObjectURL(file),
      image: null
    });
  });

  imageList.innerHTML = "";

  images.forEach((item, index) => {
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = "Escena " + (index + 1);
    imageList.appendChild(img);
  });

  updateStatus();
});

// Música opcional
musicInput.addEventListener("change", () => {
  const file = musicInput.files[0];

  if (music) URL.revokeObjectURL(music);

  music = file ? URL.createObjectURL(file) : null;
  updateStatus();
});

function formatTime(seconds) {
  const min = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);

  return String(min).padStart(2, "0") +
    ":" + String(sec).padStart(2, "0");
}

function updateStatus() {
  if (!narration || !duration) {
    status("Primero selecciona una narración.");
    return;
  }

  if (images.length === 0) {
    status("Ahora selecciona tus imágenes.");
    return;
  }

  const sceneDuration = duration / images.length;

  status(
    images.length + " imágenes preparadas. " +
    "Cada escena durará aproximadamente " +
    sceneDuration.toFixed(1) + " segundos."
  );
}

// Preparar imágenes
async function loadImages() {
  for (const item of images) {
    if (item.image) continue;

    const img = new Image();
    img.src = item.url;

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    item.image = img;
  }
}

// Crear el lienzo
function createCanvas() {
  const canvas = document.createElement("canvas");

  if (formatInput.value === "vertical") {
    canvas.width = 720;
    canvas.height = 1280;
  } else {
    canvas.width = 1280;
    canvas.height = 720;
  }

  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.objectFit = "contain";

  preview.innerHTML = "";
  preview.appendChild(canvas);

  previewCanvas = canvas;

  return canvas;
}

// Dibujar una escena con movimiento cinematográfico
function drawScene(ctx, canvas, index, progress) {
  const item = images[index];
  const img = item.image;

  const cw = canvas.width;
  const ch = canvas.height;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, cw, ch);

  if (!img) return;

  const baseScale = Math.max(
    cw / img.width,
    ch / img.height
  );

  const baseW = img.width * baseScale;
  const baseH = img.height * baseScale;

  const mode = effectsInput.value;

  const effect = mode === "all"
    ? index % 3
    : mode === "zoom" ? 0 : 1;

  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;

  if (effect === 0) {
    zoom = 1 + progress * 0.22;
  } else if (effect === 1) {
    zoom = 1.22;
    offsetX = (progress - 0.5) * cw * 0.15;
  } else {
    zoom = 1.18 - progress * 0.12;
    offsetY = (progress - 0.5) * ch * 0.10;
  }

  ctx.save();
  ctx.translate(cw / 2 + offsetX, ch / 2 + offsetY);
  ctx.scale(zoom, zoom);

  ctx.drawImage(
    img,
    -baseW / 2,
    -baseH / 2,
    baseW,
    baseH
  );

  ctx.restore();
}

// Generar video
generateButton.addEventListener("click", async () => {
  if (generating) return;

  if (!narration) {
    status("Selecciona primero tu narración.");
    return;
  }

  if (!images.length) {
    status("Selecciona al menos una imagen.");
    return;
  }

  if (!duration || !Number.isFinite(duration)) {
    status("Espera a que se calcule la duración del audio.");
    return;
  }

  if (!window.MediaRecorder ||
      !HTMLCanvasElement.prototype.captureStream) {
    status("Tu navegador no admite la grabación de video.");
    return;
  }

  generating = true;
  generateButton.disabled = true;
  generateButton.textContent = "PROCESANDO...";

  let recorder;
  let audioContext;

  try {
    status("Preparando imágenes...");

    await loadImages();

    const canvas = createCanvas();
    const ctx = canvas.getContext("2d");

    const sceneDuration = duration / images.length;
    const canvasStream = canvas.captureStream(30);

    audioContext = new AudioContext();

    const narrationElement = new Audio(narration.url);
    narrationElement.preload = "auto";

    const narrationSource =
      audioContext.createMediaElementSource(narrationElement);

    const destination = audioContext.createMediaStreamDestination();

    narrationSource.connect(destination);

    const musicElement = music ? new Audio(music) : null;

    if (musicElement) {
      musicElement.loop = true;

      const musicSource =
        audioContext.createMediaElementSource(musicElement);

      const musicGain = audioContext.createGain();
      musicGain.gain.value = 0.18;

      musicSource.connect(musicGain);
      musicGain.connect(destination);
    }

    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...destination.stream.getAudioTracks()
    ]);

    const mimeType = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ].find(type => MediaRecorder.isTypeSupported(type));

    if (!mimeType) {
      throw new Error("No se encontró un formato de grabación compatible.");
    }

    const chunks = [];

    recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 4000000
    });

    recorder.ondataavailable = event => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    const finished = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = () => reject(
        new Error("Error durante la grabación.")
      );
    });

    // Preparar el primer fotograma
    drawScene(ctx, canvas, 0, 0);

    await audioContext.resume();

    await new Promise(resolve => {
      narrationElement.addEventListener("canplay", resolve, {
        once: true
      });
      narrationElement.load();
    });

    if (musicElement) {
      await musicElement.play();
    }

    recorder.start(1000);

    await narrationElement.play();

    status("Generando video automáticamente...");

    function animate() {
      if (!generating) return;

      const currentTime = Math.min(
        narrationElement.currentTime,
        duration
      );

      const index = Math.min(
        images.length - 1,
        Math.floor(currentTime / sceneDuration)
      );

      const localTime =
        (currentTime - index * sceneDuration) / sceneDuration;

      drawScene(ctx, canvas, index, localTime);

      const percent = Math.min(
        100,
        currentTime / duration * 100
      );

      status(
        "Generando video: " + percent.toFixed(0) + "% | " +
        formatTime(currentTime) + " / " + formatTime(duration)
      );

      if (currentTime < duration && generating) {
        requestAnimationFrame(animate);
      }
    }

    requestAnimationFrame(animate);

    await new Promise(resolve => {
      narrationElement.addEventListener("ended", resolve, {
        once: true
      });
    });

    generating = false;

    if (musicElement) {
      musicElement.pause();
    }

    recorder.stop();
    await finished;

    const blob = new Blob(chunks, { type: mimeType });
    const downloadUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "video-cinematografico.webm";
    link.textContent = "DESCARGAR VIDEO TERMINADO";

    link.style.display = "block";
    link.style.textAlign = "center";
    link.style.padding = "16px";
    link.style.marginTop = "15px";
    link.style.background = "#16834e";
    link.style.color = "white";
    link.style.borderRadius = "10px";
    link.style.textDecoration = "none";
    link.style.fontWeight = "bold";

    preview.appendChild(link);

    status("¡Video terminado! Ya puedes descargarlo.");

    narrationElement.remove();
    if (musicElement) musicElement.remove();

    canvasStream.getTracks().forEach(track => track.stop());
    combinedStream.getTracks().forEach(track => track.stop());

    await audioContext.close();

  } catch (error) {
    generating = false;

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    if (audioContext && audioContext.state !== "closed") {
      await audioContext.close();
    }

    status("No se pudo generar el video: " + error.message);
  } finally {
    generating = false;
    generateButton.disabled = false;
    generateButton.textContent = "GENERAR VIDEO";
  }
});