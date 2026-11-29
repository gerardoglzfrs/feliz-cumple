<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  src: {
    type: String,
    required: true,
  },
  active: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['error'])

const video = ref(null)
const canvas = ref(null)

let context = null
let animationFrame = null
let previousFrame = 0
let motionPreference = null
let disposed = false

function stopRendering() {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame)
    animationFrame = null
  }
}

function drawFrame() {
  const source = video.value
  const output = canvas.value

  if (!context || !source || !output || source.readyState < 2) return

  const { width, height } = output

  context.clearRect(0, 0, width, height)
  context.drawImage(source, 0, 0, width, height)

  const frame = context.getImageData(0, 0, width, height)
  const pixels = frame.data

  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index]
    const green = pixels[index + 1]
    const blue = pixels[index + 2]

    // Detecta verde dominante, conservando el amarillo de la ropa.
    const dominance = green - Math.max(red, blue)

    if (green > 65 && dominance > 25) {
      const removal = Math.min(1, (dominance - 25) / 55)

      pixels[index + 3] = Math.round(
        pixels[index + 3] * (1 - removal),
      )

      // Reduce el reflejo verde en los bordes semitransparentes.
      if (removal > 0 && removal < 1) {
        pixels[index + 1] = Math.round(
          green - dominance * removal,
        )
      }
    }
  }

  context.putImageData(frame, 0, 0)
}

function render(time) {
  animationFrame = null

  if (disposed || !props.active || motionPreference?.matches) return

  // Limita el procesamiento a aproximadamente 24 fotogramas/segundo.
  if (time - previousFrame >= 1000 / 24) {
    try {
      drawFrame()
    } catch {
      handleError()
      return
    }

    previousFrame = time
  }

  animationFrame = requestAnimationFrame(render)
}

function prepareCanvas() {
  const source = video.value
  const output = canvas.value

  if (!source?.videoWidth || !output) return false

  // Resolución moderada para mantener buen rendimiento en iPhone.
  const width = Math.min(source.videoWidth, 360)

  output.width = width
  output.height = Math.round(
    width * source.videoHeight / source.videoWidth,
  )

  context = output.getContext('2d', {
    willReadFrequently: true,
  })

  return Boolean(context)
}

async function syncPlayback() {
  const source = video.value

  stopRendering()

  if (!source || disposed) return

  if (!props.active || motionPreference?.matches) {
    source.pause()

    if (source.readyState >= 2) {
      try {
        drawFrame()
      } catch {
        handleError()
      }
    }

    return
  }

  try {
    await source.play()

    if (
      disposed ||
      !props.active ||
      motionPreference?.matches
    ) {
      source.pause()
      return
    }

    if (animationFrame === null) {
      previousFrame = 0
      animationFrame = requestAnimationFrame(render)
    }
  } catch {
    // Si Safari bloquea autoplay, se reintenta al tocar la página.
  }
}

function handleLoaded() {
  if (!prepareCanvas()) return

  try {
    drawFrame()
  } catch {
    handleError()
    return
  }

  syncPlayback()
}

function handleError() {
  stopRendering()
  video.value?.pause()
  emit('error')
}

watch(() => props.active, syncPlayback)

onMounted(() => {
  video.value.muted = true

  motionPreference = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  )

  motionPreference.addEventListener('change', syncPlayback)
  document.addEventListener('pointerdown', syncPlayback)
})

onBeforeUnmount(() => {
  disposed = true
  stopRendering()
  video.value?.pause()

  motionPreference?.removeEventListener('change', syncPlayback)
  document.removeEventListener('pointerdown', syncPlayback)
})
</script>

<template>
  <div class="chroma-character">
    <video
      ref="video"
      class="chroma-source"
      :src="src"
      muted
      loop
      playsinline
      preload="auto"
      aria-hidden="true"
      tabindex="-1"
      @loadeddata="handleLoaded"
      @error="handleError"
    />

    <canvas
      ref="canvas"
      class="chroma-output"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.chroma-character {
  width: 100%;
  pointer-events: none;
}

.chroma-source {
  display: none;
}

.chroma-output {
  display: block;
  width: 100%;
  height: auto;
  background: transparent;
}
</style>