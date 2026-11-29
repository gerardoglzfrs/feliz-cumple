<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const extinguished = ref(false)
const microphoneState = ref('idle')
const microphoneMessage = ref('')
const volume = ref(0)

const id = `cake-${Math.random().toString(36).slice(2, 10)}`

let stream = null
let audioContext = null
let source = null
let analyser = null
let animationFrame = null
let timeout = null
let requestVersion = 0

const busy = computed(() =>
  ['requesting', 'calibrating', 'listening'].includes(microphoneState.value),
)

const buttonText = computed(() => {
  if (microphoneState.value === 'requesting') return 'Esperando permiso…'
  if (microphoneState.value === 'calibrating') return 'Preparando micrófono…'
  if (microphoneState.value === 'listening') return 'Escuchando tu soplido…'

  return microphoneState.value === 'error'
    ? 'Intentar de nuevo'
    : 'Activar micrófono'
})

const confettiColors = [
  '#ffe08a',
  '#d6a1ef',
  '#a58bea',
  '#f3b4d7',
  '#8dc9ef',
]

const confetti = Array.from({ length: 150 }, (_, index) => ({
  id: index,
  style: {
    '--x': `${Math.random() * 100}%`,
    '--dx': `${(Math.random() - 0.5) * 30}vw`,
    '--rotation': `${Math.random() * 900 - 450}deg`,
    '--delay': `${Math.random() * 1.2}s`,
    '--duration': `${3 + Math.random() * 2}s`,
    '--color': confettiColors[index % confettiColors.length],
  },
}))

function releaseMicrophone() {
  requestVersion++

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame)
    animationFrame = null
  }

  clearTimeout(timeout)
  timeout = null

  stream?.getTracks().forEach(track => track.stop())
  stream = null

  source?.disconnect()
  source = null
  analyser = null

  const context = audioContext
  audioContext = null

  if (context && context.state !== 'closed') {
    context.close().catch(() => {})
  }

  volume.value = 0
}

function extinguishCandles() {
  if (extinguished.value) return

  extinguished.value = true
  releaseMicrophone()

  microphoneState.value = 'done'
  microphoneMessage.value = 'Tu deseo está guardado'
}

function stopListening() {
  releaseMicrophone()
  microphoneState.value = 'idle'
  microphoneMessage.value = 'Puedes activar el micrófono cuando quieras.'
}

function failMicrophone(message) {
  releaseMicrophone()
  microphoneState.value = 'error'
  microphoneMessage.value = message
}

async function startMicrophone() {
  if (busy.value || extinguished.value) return

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    microphoneState.value = 'error'
    microphoneMessage.value =
      'El micrófono no está disponible aquí. Puedes apagar las velitas con el botón.'
    return
  }

  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext

  if (!AudioContextClass) {
    microphoneState.value = 'error'
    microphoneMessage.value =
      'Tu navegador no permite esta función. Usa el botón para apagar las velitas.'
    return
  }

  microphoneState.value = 'requesting'
  microphoneMessage.value = 'Acepta el permiso para usar el micrófono.'

  const version = ++requestVersion

  try {
    const context = new AudioContextClass()
    audioContext = context

    // Se inicia desde el toque para favorecer compatibilidad con Safari.
    const resumePromise = context.resume().catch(() => {})

    const newStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    })

    // Libera el micrófono si se canceló mientras aparecía el permiso.
    if (version !== requestVersion || extinguished.value) {
      newStream.getTracks().forEach(track => track.stop())
      return
    }

    stream = newStream

    await resumePromise

    if (version !== requestVersion || extinguished.value) return

    if (context.state !== 'running') {
      throw new Error('AudioContextUnavailable')
    }

    source = context.createMediaStreamSource(stream)
    analyser = context.createAnalyser()
    analyser.fftSize = 2048

    // El micrófono no se conecta a los altavoces.
    source.connect(analyser)

    const samples = new Float32Array(analyser.fftSize)

    let calibrationStarted = null
    let baselineTotal = 0
    let baselineFrames = 0
    let baseline = 0
    let blowStarted = null

    microphoneState.value = 'calibrating'
    microphoneMessage.value = 'Espera un momentito antes de soplar…'

    function listen(time) {
      if (
        version !== requestVersion ||
        extinguished.value ||
        !analyser
      ) return

      analyser.getFloatTimeDomainData(samples)

      let total = 0

      for (const sample of samples) {
        total += sample * sample
      }

      const rms = Math.sqrt(total / samples.length)

      volume.value = Math.min(100, rms * 650)

      if (calibrationStarted === null) {
        calibrationStarted = time
      }

      if (time - calibrationStarted < 750) {
        baselineTotal += rms
        baselineFrames++
      } else {
        if (microphoneState.value === 'calibrating') {
          baseline = baselineTotal / Math.max(1, baselineFrames)
          microphoneState.value = 'listening'
          microphoneMessage.value =
            'Ahora sí: pide tu deseo y sopla cerca del micrófono.'
        }

        const threshold = Math.max(0.045, baseline * 2.6)

        if (rms > threshold) {
          if (blowStarted === null) blowStarted = time

          if (time - blowStarted >= 220) {
            extinguishCandles()
            return
          }
        } else {
          blowStarted = null
        }
      }

      animationFrame = requestAnimationFrame(listen)
    }

    animationFrame = requestAnimationFrame(listen)

    timeout = setTimeout(() => {
      if (version !== requestVersion || extinguished.value) return

      failMicrophone(
        'No alcancé a escuchar el soplido. Puedes intentarlo otra vez o usar el botón.',
      )
    }, 20000)
  } catch (error) {
    if (version !== requestVersion) return

    const denied =
      error.name === 'NotAllowedError' ||
      error.name === 'PermissionDeniedError'

    failMicrophone(
      denied
        ? 'No se habilitó el micrófono. Puedes apagar las velitas con el botón.'
        : 'No pude acceder al micrófono. Puedes intentar de nuevo o usar el botón.',
    )
  }
}

function handleVisibility() {
  if (document.hidden && busy.value) {
    stopListening()
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibility)
})

onBeforeUnmount(() => {
  releaseMicrophone()
  document.removeEventListener('visibilitychange', handleVisibility)
})
</script>

<template>
  <section class="birthday-cake" aria-label="Pide un deseo">
    <p class="cake-subtitle">✦ Con cariño, tu pequeño dino ✦</p>

    <div class="cake-stage">
      <svg
        class="cake-art"
        viewBox="0 0 480 390"
        role="img"
        :aria-label="
          extinguished
            ? 'Pastel rosa de dos pisos con las velitas de 18 apagadas'
            : 'Pastel rosa de dos pisos con las velitas de 18 encendidas'
        "
      >
        <defs>
          <linearGradient
            :id="`${id}-pink-body`"
            x1="0"
            y1="0"
            x2="1"
            y2="0"
          >
            <stop offset="0%" stop-color="#e95b89" />
            <stop offset="45%" stop-color="#ff8eaf" />
            <stop offset="100%" stop-color="#dc477b" />
          </linearGradient>

          <linearGradient
            :id="`${id}-pink-top`"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stop-color="#ffd0e6" />
            <stop offset="100%" stop-color="#f995c5" />
          </linearGradient>

          <linearGradient
            :id="`${id}-white-wax`"
            x1="0"
            y1="0"
            x2="1"
            y2="0"
          >
            <stop offset="0%" stop-color="#d8d9e7" />
            <stop offset="40%" stop-color="#ffffff" />
            <stop offset="75%" stop-color="#fffaff" />
            <stop offset="100%" stop-color="#dedcea" />
          </linearGradient>

          <linearGradient
            :id="`${id}-plate`"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stop-color="#faf0fc" />
            <stop offset="100%" stop-color="#bcb0d6" />
          </linearGradient>

          <radialGradient :id="`${id}-glow`">
            <stop offset="0%" stop-color="#ffda7c" stop-opacity=".6" />
            <stop offset="100%" stop-color="#ffda7c" stop-opacity="0" />
          </radialGradient>

          <linearGradient
            :id="`${id}-flame`"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stop-color="#fffbd5" />
            <stop offset="45%" stop-color="#ffe88b" />
            <stop offset="100%" stop-color="#ff9c32" />
          </linearGradient>
        </defs>

        <!-- Plato -->
        <ellipse cx="240" cy="351" rx="195" ry="21" fill="#76638e" />

        <ellipse
          cx="240"
          cy="345"
          rx="195"
          ry="21"
          :fill="`url(#${id}-plate)`"
        />

        <ellipse cx="240" cy="340" rx="177" ry="13" fill="#fff2fa" />

        <!-- Piso inferior -->
        <path
          d="M76 258H404V319
             C404 364 76 364 76 319Z"
          :fill="`url(#${id}-pink-body)`"
        />

        <path
          d="M91 277V317"
          stroke="#ffbad0"
          stroke-width="7"
          stroke-linecap="round"
          opacity=".25"
        />

        <!-- Sombra de la cobertura inferior -->
        <path
          d="M76 258
             C110 233 370 233 404 258
             V285
             Q396 303 384 286
             Q372 271 357 282
             L337 298
             Q322 310 308 296
             Q290 278 274 287
             L247 306
             Q231 317 215 300
             Q198 282 181 288
             L154 310
             Q138 323 125 304
             L112 287
             Q98 274 87 288
             Q80 295 76 286Z"
          fill="#d34d86"
          opacity=".3"
          transform="translate(0 4)"
        />

        <!-- Cobertura inferior -->
        <path
          d="M76 258
             C110 233 370 233 404 258
             V285
             Q396 303 384 286
             Q372 271 357 282
             L337 298
             Q322 310 308 296
             Q290 278 274 287
             L247 306
             Q231 317 215 300
             Q198 282 181 288
             L154 310
             Q138 323 125 304
             L112 287
             Q98 274 87 288
             Q80 295 76 286Z"
          :fill="`url(#${id}-pink-top)`"
        />

        <ellipse
          cx="240"
          cy="258"
          rx="164"
          ry="37"
          :fill="`url(#${id}-pink-top)`"
        />

        <!-- Chispitas inferiores -->
        <g stroke-width="5" stroke-linecap="round">
          <path
            d="M99 254l5 6 M184 277l4 7 M329 250l5 6"
            stroke="#8cdbed"
          />
          <path
            d="M120 244l7-2 M285 278l8-2 M367 264l6-2"
            stroke="#ffe187"
          />
          <path
            d="M142 271l4 6 M306 243l5-3 M348 278l6 3"
            stroke="#fff2fa"
          />
          <path
            d="M103 276l5 4 M211 283l6-2 M381 251l3 6"
            stroke="#be9de7"
          />
        </g>

        <!-- Sombra entre pisos -->
        <ellipse
          cx="240"
          cy="246"
          rx="110"
          ry="19"
          fill="#bd3c78"
          opacity=".25"
        />

        <!-- Piso superior -->
        <path
          d="M136 178H344V233
             C344 268 136 268 136 233Z"
          :fill="`url(#${id}-pink-body)`"
        />

        <path
          d="M148 193V228"
          stroke="#ffc2d3"
          stroke-width="6"
          stroke-linecap="round"
          opacity=".3"
        />

        <!-- Sombra de la cobertura superior -->
        <path
          d="M136 178H344V205
             Q338 218 326 207
             Q310 193 296 207
             L279 225
             Q266 238 253 222
             Q238 202 222 215
             L206 232
             Q192 247 179 227
             L168 211
             Q154 197 145 213
             Q138 224 136 209Z"
          fill="#d34d86"
          opacity=".25"
          transform="translate(0 4)"
        />

        <!-- Cobertura superior -->
        <path
          d="M136 178H344V205
             Q338 218 326 207
             Q310 193 296 207
             L279 225
             Q266 238 253 222
             Q238 202 222 215
             L206 232
             Q192 247 179 227
             L168 211
             Q154 197 145 213
             Q138 224 136 209Z"
          :fill="`url(#${id}-pink-top)`"
        />

        <ellipse
          cx="240"
          cy="178"
          rx="104"
          ry="26"
          :fill="`url(#${id}-pink-top)`"
        />

        <!-- Chispitas superiores -->
        <g stroke-width="4" stroke-linecap="round">
          <path
            d="M154 180l5-3 M233 191l4 5 M311 175l6 3"
            stroke="#8cdbed"
          />
          <path
            d="M170 166l6 2 M281 192l6-2 M325 188l5-2"
            stroke="#ffe187"
          />
          <path
            d="M182 188l5 3 M251 171l6-2 M302 193l4 4"
            stroke="#fff8fd"
          />
          <path
            d="M207 177l5-3 M292 165l3 5"
            stroke="#bd96e4"
          />
        </g>

        <!-- Sombras de las velitas -->
        <ellipse
          cx="200"
          cy="177"
          rx="32"
          ry="6"
          fill="#b65c91"
          opacity=".25"
        />

        <ellipse
          cx="276"
          cy="177"
          rx="33"
          ry="6"
          fill="#b65c91"
          opacity=".25"
        />

        <!-- Velita blanca: 1 -->
        <path
          d="M172 96
             L194 79
             Q198 76 204 78
             Q210 79 210 85
             V157H224V176H174V157H190V104
             L180 111
             Q175 114 172 109
             Q168 102 172 96Z"
          :fill="`url(#${id}-white-wax)`"
          stroke="#c8b8d5"
          stroke-width="2"
          stroke-linejoin="round"
        />

        <!-- Velita blanca: 8 -->
        <path
          fill-rule="evenodd"
          d="M276 78
             C253 78 244 89 244 105
             C244 116 249 123 257 127
             C245 132 240 140 240 151
             C240 169 253 178 276 178
             C299 178 312 169 312 151
             C312 140 307 132 295 127
             C303 123 308 116 308 105
             C308 89 299 78 276 78Z

             M276 95
             C267 95 263 99 263 106
             C263 113 267 117 276 117
             C285 117 289 113 289 106
             C289 99 285 95 276 95Z

             M276 136
             C265 136 260 141 260 149
             C260 157 265 161 276 161
             C287 161 292 157 292 149
             C292 141 287 136 276 136Z"
          :fill="`url(#${id}-white-wax)`"
          stroke="#c8b8d5"
          stroke-width="2"
          stroke-linejoin="round"
        />

        <!-- Mechas -->
        <path
          d="M201 79V68 M276 78V67"
          stroke="#63473d"
          stroke-width="3"
          stroke-linecap="round"
        />

        <!-- Llamas encendidas -->
        <g v-if="!extinguished">
          <g
            v-for="(x, index) in [201, 276]"
            :key="`flame-${index}`"
          >
            <circle
              :cx="x"
              cy="54"
              r="43"
              :fill="`url(#${id}-glow)`"
              class="flame-glow"
            />

            <path
              class="candle-flame"
              :style="{ animationDelay: `${index * -0.3}s` }"
              :d="`
                M${x} 70
                C${x - 13} 63 ${x - 9} 48 ${x} 29
                C${x + 8} 45 ${x + 14} 63 ${x} 70Z
              `"
              :fill="`url(#${id}-flame)`"
            />

            <ellipse
              :cx="x"
              cy="62"
              rx="3"
              ry="6"
              fill="#fffde5"
            />
          </g>
        </g>

        <!-- Humo al apagarse -->
        <g v-else>
          <g
            v-for="(x, index) in [201, 276]"
            :key="`smoke-${index}`"
          >
            <circle
              v-for="particle in 3"
              :key="particle"
              class="smoke-particle"
              :cx="x"
              :cy="65 - particle * 5"
              :r="4 + particle * 2"
              :style="{ animationDelay: `${particle * 0.15}s` }"
              fill="#e6dcea"
            />
          </g>
        </g>
      </svg>

      <Teleport to="body">
      <div
        v-if="extinguished"
        class="cake-confetti"
        aria-hidden="true"
      >
        <span
          v-for="piece in confetti"
          :key="piece.id"
          :style="piece.style"
        ></span>
      </div>
      </Teleport>
    </div>

    <template v-if="!extinguished">
      <p class="wish-instruction">
        Cierra los ojos, pide un deseo y sopla las velitas
      </p>

      <button
        type="button"
        class="microphone-button"
        :disabled="busy"
        @click="startMicrophone"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
        </svg>

        {{ buttonText }}
      </button>

      <div v-if="busy" class="microphone-feedback">
        <div
          class="microphone-meter"
          role="meter"
          aria-label="Nivel del micrófono"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(volume)"
        >
          <span :style="{ width: `${volume}%` }"></span>
        </div>

        <button
          type="button"
          class="cake-text-button"
          @click="stopListening"
        >
          Cancelar micrófono
        </button>
      </div>

      <button
        type="button"
        class="cake-text-button manual-button"
        @click="extinguishCandles"
      >
        Apagar las velitas
      </button>

      <p class="microphone-status" role="status">
        {{ microphoneMessage }}
      </p>

    </template>

    <div v-else class="wish-complete" role="status">
      <span aria-hidden="true">✦</span>
      <h2>Tu deseo está guardado</h2>
      <p>Que este nuevo año te regale momentos tan bonitos como tú.</p>
    </div>
  </section>
</template>

<style scoped>
.birthday-cake {
  position: relative;
  width: 100%;
  text-align: center;
}

.cake-subtitle {
  color: #f1d494;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(1.2rem, 3vw, 1.65rem);
  font-style: italic;
}

.cake-stage {
  position: relative;
  width: min(100%, 470px);
  margin: 8px auto 0;
}

.cake-art {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 14px 18px #09051c50);
}

.candle-flame {
  transform-box: fill-box;
  transform-origin: center bottom;
  animation: candle-flicker 850ms ease-in-out infinite alternate;
}

.flame-glow {
  animation: flame-glow 1500ms ease-in-out infinite alternate;
}

.wish-instruction {
  max-width: 500px;
  margin: 0 auto 18px;
  color: #fff2d5;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(1.3rem, 3vw, 1.7rem);
  line-height: 1.35;
}

.microphone-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: min(100%, 360px);
  min-height: 52px;
  padding: 12px 18px;
  border: 1px solid #ffe9a3;
  border-radius: 999px;
  background: linear-gradient(135deg, #f5cf77, #e7ac43);
  color: #28123c;
  font: 800 1rem 'Nunito', sans-serif;
  cursor: pointer;
  box-shadow: 0 5px 22px #efbc4c20;
}

.microphone-button:disabled {
  cursor: default;
  opacity: 0.85;
}

.microphone-button svg {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.cake-text-button {
  padding: 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #f3e6f6;
  font: 600 0.95rem 'Nunito', sans-serif;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.manual-button {
  display: block;
  margin: 8px auto 0;
}

.microphone-feedback {
  width: min(100%, 300px);
  margin: 14px auto 0;
}

.microphone-meter {
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: #ffffff15;
}

.microphone-meter span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #bd8bd7, #ffe08a);
  transition: width 80ms linear;
}

.microphone-status {
  max-width: 430px;
  margin: 10px auto 0;
  color: #e9d7f0;
  font-size: 0.9rem;
  line-height: 1.5;
}

.microphone-status:empty {
  display: none;
}



.microphone-button:focus-visible,
.cake-text-button:focus-visible {
  outline: 2px solid #ffe08a;
  outline-offset: 4px;
}

.wish-complete {
  animation: wish-appear 600ms ease both;
}

.wish-complete > span {
  color: #ffe08a;
  font-size: 1.7rem;
}

.wish-complete h2 {
  margin: 8px 0;
  color: #fff2d5;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(1.8rem, 4vw, 2.5rem);
}

.wish-complete p {
  margin: 0 auto;
  max-width: 420px;
  color: #e9d7f0;
  font-size: 1rem;
  line-height: 1.6;
}

.smoke-particle {
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
  animation: candle-smoke 1800ms ease-out both;
}

.cake-confetti {
  position: fixed;
  z-index: 2000;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.cake-confetti span {
  position: absolute;
  top: -20px;
  left: var(--x);
  width: 7px;
  height: 12px;
  border-radius: 2px;
  background: var(--color);
  opacity: 0;
  animation:
    confetti-fall var(--duration) ease-out var(--delay) both;
}

@keyframes candle-flicker {
  from {
    transform: rotate(-4deg) scale(0.95, 1);
  }

  to {
    transform: rotate(4deg) scale(1.05, 0.92);
  }
}

@keyframes flame-glow {
  from {
    opacity: 0.65;
  }

  to {
    opacity: 1;
  }
}

@keyframes candle-smoke {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.5);
  }

  20% {
    opacity: 0.5;
  }

  100% {
    opacity: 0;
    transform: translate(14px, -65px) scale(2.5);
  }
}

@keyframes confetti-fall {
  0% {
    opacity: 0;
    transform: translate(0, 0) rotate(0);
  }

  10% {
    opacity: 1;
  }

  100% {
    opacity: 0;
    transform:
      translate(var(--dx), calc(100svh + 40px))
      rotate(var(--rotation));
  }
}

@keyframes wish-appear {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 700px) {
  .cake-stage {
    width: min(100%, 360px);
  }

  .microphone-button {
    font-size: 0.95rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .candle-flame,
  .flame-glow,
  .smoke-particle,
  .wish-complete {
    animation: none;
  }

  .cake-confetti {
    display: none;
  }

  .microphone-meter span {
    transition: none;
  }
}
</style>