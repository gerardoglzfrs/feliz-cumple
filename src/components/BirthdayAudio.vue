<script setup>
import { computed, ref } from 'vue'

const audio = ref(null)
const loading = ref(true)
const playing = ref(false)
const current = ref(0)
const duration = ref(0)
const error = ref('')
const progress = computed(() => duration.value ? current.value / duration.value * 100 : 0)
function formatTime(value) {
  const seconds = Number.isFinite(value) ? Math.floor(value) : 0
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
function syncTime() {
  current.value = audio.value.currentTime
  duration.value = Number.isFinite(audio.value.duration) ? audio.value.duration : 0
}
async function toggle() {
  if (!audio.value) return
  if (playing.value) audio.value.pause()
  else {
    try {
      error.value = ''
      await audio.value.play()
    } catch {
      error.value = 'No se pudo reproducir. Intenta de nuevo.'
    }
  }
}
function seek(event) {
  if (!duration.value) return
  audio.value.currentTime = Number(event.target.value)
  syncTime()
}
</script>

<template>
  <section class="voice-player" aria-label="Un audio para ti">
    <audio ref="audio" src="/voice/Voz.m4a" preload="auto"
      @loadedmetadata="syncTime" @canplay="loading = false" @durationchange="syncTime" @timeupdate="syncTime"
      @play="playing = true" @pause="playing = false" @ended="playing = false"
      @error="loading = false; error = 'No se pudo cargar el audio.'" />
    <span class="voice-star" aria-hidden="true">✦</span>
    <div class="voice-heading">
      <span class="voice-eyebrow">CON MUCHO AMOR DE MÍ PARA TI</span>
      <h2>Flaquita hermosa de ojitos bonitos</h2>
    </div>
    <div v-if="loading && !error" class="media-skeleton audio-skeleton" role="status" aria-label="Cargando audio"></div>
    <div v-show="!loading || error" class="voice-controls">
      <button type="button" class="voice-play" :disabled="loading" :aria-label="playing ? 'Pausar audio' : 'Reproducir audio'" @click="toggle">
        <svg v-if="playing" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path class="play-triangle" d="m9 5 11 7-11 7Z" /></svg>
      </button>
      <div class="voice-track">
        <input type="range" min="0" :max="duration || 0" step="0.1" :value="current"
          :disabled="!duration" :style="{ '--progress': `${progress}%` }"
          aria-label="Posición del audio" :aria-valuetext="`${formatTime(current)} de ${formatTime(Math.round(duration))}`" @input="seek" />
        <div class="voice-times"><span>{{ formatTime(current) }}</span><span>{{ formatTime(Math.round(duration)) }}</span></div>
      </div>
    </div>
    <p v-if="error" class="voice-error" role="status">{{ error }}</p>
  </section>
</template>

<style scoped>
.audio-skeleton { height: 62px; border-radius: 999px; }
.voice-play:disabled { opacity: 0.5; cursor: default; }
.voice-player {
  grid-column: 1 / -1;
  width: min(100%, 620px);
  margin: 4px auto 0;
  padding: clamp(20px, 4vw, 30px);
  border: 1px solid #d9b57655;
  border-radius: 24px;
  background: radial-gradient(ellipse at top, #bc81d51c, transparent 70%), linear-gradient(135deg, #2c1949, #1a1036);
  box-shadow: 0 12px 32px #09041f35, inset 0 1px 0 #fff1cf0c;
  text-align: center;
}
.voice-star { display: block; color: #f3d38a; font-size: 1.5rem; margin-bottom: 10px; }
.voice-eyebrow { font-size: 0.65rem; letter-spacing: 0.2em; color: #ccb5d6; }
.voice-heading h2 { margin: 6px 0 22px; font-size: clamp(1.65rem, 4vw, 2rem); color: #fff2d5; }
.voice-controls { display: flex; align-items: center; gap: 16px; }
.voice-play {
  display: grid; place-items: center; flex: 0 0 50px; height: 50px;
  padding: 0; border: 1px solid #ffe5a2; border-radius: 50%;
  background: linear-gradient(135deg, #f7d889, #e6ae43); color: #26143d;
  box-shadow: 0 4px 18px #e6ae4320; cursor: pointer;
}
.voice-play svg { width: 23px; height: 23px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; }
.voice-play .play-triangle { fill: currentColor; stroke-width: 1; }
.voice-track { flex: 1; min-width: 0; }
.voice-track input {
  display: block; appearance: none; -webkit-appearance: none; width: 100%; height: 6px;
  margin: 12px 0; border-radius: 999px;
  background: linear-gradient(to right, #f3d38a var(--progress), #b595cc40 var(--progress)); cursor: pointer;
}
.voice-track input::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 14px; height: 14px; border: 2px solid #fff0ca; border-radius: 50%; background: #efc76b; }
.voice-track input::-moz-range-thumb { width: 10px; height: 10px; border: 2px solid #fff0ca; border-radius: 50%; background: #efc76b; }
.voice-times { display: flex; justify-content: space-between; color: #d6c4df; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.voice-error { margin-top: 12px; color: #f3c4db; font-size: 0.85rem; }
.voice-play:focus-visible, .voice-track input:focus-visible { outline: 2px solid #ffe08a; outline-offset: 5px; }
</style>
