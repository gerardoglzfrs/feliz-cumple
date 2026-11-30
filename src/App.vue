<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'

import { dragPath } from './utils/wordSelection.js'

import CoralineCompanion from './components/CoralineCompanion.vue'
import MemoriesCarousel from './components/MemoriesCarousel.vue'
import BirthdayCake from './components/BirthdayCake.vue'
import BirthdayAudio from './components/BirthdayAudio.vue'
import ExpandableMedia from './components/ExpandableMedia.vue'

const buildVersion = __BUILD_VERSION__

const SIZE = 14
const CHARACTER_VIDEO = '/video/video1.mp4'

const BIRTHDAY_VIDEO = '/video/felicitacion.mp4'
const candlesExtinguished = ref(false)
const birthdayVideoReady = ref(false)
const birthdayVideoError = ref(false)

const words = [
  'FLAQUITA',
  'DINO',
  'HELLO',
  'MOR',
  'OJITOS',
  'CUCHURRUMINA',
]

async function previewSurprise() {
  cancelSelection()
  clearKeyboardSelection()
  restorePageScroll()
  stage.value = 'surprise'
  await nextTick()
  window.scrollTo({ top: 0, behavior: 'instant' })
  surpriseHeading.value?.focus({ preventScroll: true })
}

const directions = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
]

function createPuzzle() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const grid = Array.from(
      { length: SIZE },
      () => Array(SIZE).fill(''),
    )

    let placed = 0

    for (const word of [...words].sort((a, b) => b.length - a.length)) {
      const options = []

      for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
          for (const [dr, dc] of directions) {
            const cells = Array.from(word, (_, index) => [
              row + dr * index,
              col + dc * index,
            ])

            const fits = cells.every(([r, c], index) =>
              r >= 0 &&
              r < SIZE &&
              c >= 0 &&
              c < SIZE &&
              (!grid[r][c] || grid[r][c] === word[index]),
            )

            if (fits) options.push(cells)
          }
        }
      }

      if (!options.length) break

      const cells = options[Math.floor(Math.random() * options.length)]

      cells.forEach(([row, col], index) => {
        grid[row][col] = word[index]
      })

      placed++
    }

    if (placed === words.length) {
      const alphabet = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'

      return grid.flat().map(letter =>
        letter || alphabet[Math.floor(Math.random() * alphabet.length)],
      )
    }
  }

  throw new Error('No se pudo generar la sopa de letras.')
}

const letters = createPuzzle()

const foundWords = ref([])
const foundPaths = ref([])
const selection = ref([])
const message = ref('')

const stage = ref('playing')

const experienceElement = ref(null)
const gridElement = ref(null)
const smallDoor = ref(null)
const portalButton = ref(null)
const surpriseHeading = ref(null)

const arrivalStyle = ref({})
const characterWidth = ref(0)
const characterFailed = ref(false)
const characterGroundOffset = ref(0)
let characterFeet = null
let groundFrame = null

function alignCharacterToGarden() {
  if (!characterFeet || window.innerWidth > 900 || !experienceElement.value) return
  const canvas = experienceElement.value.querySelector('.chroma-output')
  const page = experienceElement.value.closest('.birthday-page')
  if (!canvas || !page) return
  const frame = canvas.getBoundingClientRect()
  const garden = page.getBoundingClientRect()
  // La capa del jardín se dibuja a 100% de ancho y anclada abajo.
  const scale = garden.width / 941
  const imageHeight = Math.min(frame.height, frame.width / characterFeet.ratio)
  const imageWidth = imageHeight * characterFeet.ratio
  const footX = frame.left + (frame.width - imageWidth) / 2 + imageWidth * characterFeet.x
  const footY = frame.bottom - imageHeight * (1 - characterFeet.y)
  const gardenX = (footX - garden.left) / scale
  // Línea superior de la barda en jardin2.png: (456, 1348) a (941, 1264).
  const wallY = 1348 - (gardenX - 456) * 84 / 485
  const groundY = garden.bottom - (1672 - wallY) * scale
  const offset = characterGroundOffset.value + groundY - footY
  if (Math.abs(offset - characterGroundOffset.value) > 0.5) characterGroundOffset.value = offset
}

function scheduleGroundAlignment() {
  cancelAnimationFrame(groundFrame)
  groundFrame = requestAnimationFrame(alignCharacterToGarden)
}

async function characterReady(feet) {
  characterFeet = feet
  await nextTick()
  scheduleGroundAlignment()
}

let startIndex = null
let pointerId = null
let keyboardStart = null
let previousOverflow = null
let resizeObserver = null

const foundCount = computed(() => foundWords.value.length)
const remaining = computed(() => words.length - foundCount.value)

const selectedCells = computed(() => new Set(selection.value))
const foundCells = computed(() => new Set(foundPaths.value.flat()))

const portalVisible = computed(() =>
  ['summoning', 'ready', 'opening'].includes(stage.value),
)

const characterVisible = computed(() =>
  stage.value === 'playing' &&
  characterWidth.value > 0 &&
  !characterFailed.value,
)

/* Selección de palabras */
function getPath(start, end) {
  const startRow = Math.floor(start / SIZE)
  const startCol = start % SIZE
  const endRow = Math.floor(end / SIZE)
  const endCol = end % SIZE

  const rowDifference = endRow - startRow
  const colDifference = endCol - startCol

  if (
    rowDifference !== 0 &&
    colDifference !== 0 &&
    Math.abs(rowDifference) !== Math.abs(colDifference)
  ) {
    return []
  }

  const length = Math.max(
    Math.abs(rowDifference),
    Math.abs(colDifference),
  ) + 1

  const dr = Math.sign(rowDifference)
  const dc = Math.sign(colDifference)

  return Array.from({ length }, (_, index) =>
    (startRow + dr * index) * SIZE + startCol + dc * index,
  )
}

function selectionAtPosition(event) {
  const grid = gridElement.value
  const rect = grid.getBoundingClientRect()
  const col = (event.clientX - rect.left - grid.clientLeft) / grid.clientWidth * SIZE - 0.5
  const row = (event.clientY - rect.top - grid.clientTop) / grid.clientHeight * SIZE - 0.5
  return dragPath(startIndex, row, col, SIZE)
}

function startSelection(event) {
  if (
    stage.value !== 'playing' ||
    !event.isPrimary ||
    event.button !== 0 ||
    pointerId !== null
  ) return

  const cell = event.target.closest('[data-index]')
  if (!cell) return

  event.preventDefault()

  keyboardStart = null
  startIndex = Number(cell.dataset.index)
  pointerId = event.pointerId
  selection.value = [startIndex]
  message.value = ''

  gridElement.value.setPointerCapture(pointerId)
}

function moveSelection(event) {
  if (event.pointerId !== pointerId || startIndex === null) return

  event.preventDefault()
  selection.value = selectionAtPosition(event)
}

function cancelSelection() {
  const activePointer = pointerId

  pointerId = null
  startIndex = null
  selection.value = []

  if (
    activePointer !== null &&
    gridElement.value?.hasPointerCapture(activePointer)
  ) {
    gridElement.value.releasePointerCapture(activePointer)
  }
}

function checkSelection(path) {
  if (path.length < 2) return

  const text = path.map(index => letters[index]).join('')
  const reversed = [...text].reverse().join('')
  const word = words.find(item => item === text || item === reversed)

  if (!word) {
    message.value = 'Sigue buscando, flaquita.'
    return
  }

  if (foundWords.value.includes(word)) {
    message.value = 'Esa palabra ya la encontraste.'
    return
  }

  foundWords.value = [...foundWords.value, word]
  foundPaths.value = [...foundPaths.value, [...path]]
  message.value = `¡Encontraste ${word.toLowerCase()}!`
}

function finishSelection(event) {
  if (event.pointerId !== pointerId || startIndex === null) return

  const path = selectionAtPosition(event)

  cancelSelection()
  checkSelection(path)
}

function clearKeyboardSelection() {
  keyboardStart = null
  selection.value = []
}

function selectWithKeyboard(index, event) {
  if (event.detail !== 0 || stage.value !== 'playing') return

  if (keyboardStart === null) {
    keyboardStart = index
    selection.value = [index]
    message.value = 'Ahora selecciona la última letra.'
    return
  }

  const path = getPath(keyboardStart, index)

  clearKeyboardSelection()
  checkSelection(path)
}

/* Tamaño del personaje */
function updateCharacterSize() {
  if (window.innerWidth <= 900) {
    characterWidth.value = 100
    scheduleGroundAlignment()
    return
  }

  if (!experienceElement.value) return

  const rect = experienceElement.value.getBoundingClientRect()
  const availableWidth = window.innerWidth - rect.right - 32

  const width = Math.min(
    300,
    window.innerHeight * 0.36,
    availableWidth,
  )

  characterWidth.value = width >= 70 ? Math.floor(width) : 0
}

/* Puerta mágica */
function restorePageScroll() {
  if (previousOverflow === null) return

  document.body.style.overflow = previousOverflow
  previousOverflow = null
}

watch(foundCount, async (count) => {
  if (count !== words.length || stage.value !== 'playing') return

  clearKeyboardSelection()
  await nextTick()

  const origin = smallDoor.value.getBoundingClientRect()
  const targetWidth = Math.min(window.innerWidth * 0.58, 220)

  arrivalStyle.value = {
    '--origin-x': `${origin.left + origin.width / 2 - window.innerWidth / 2}px`,
    '--origin-y': `${origin.top + origin.height / 2 - window.innerHeight / 2}px`,
    '--origin-scale': String(origin.width / targetWidth),
  }

  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'

  stage.value = 'summoning'
})

async function finishArrival(event) {
  if (
    event.target !== event.currentTarget ||
    event.animationName !== 'door-arrive' ||
    stage.value !== 'summoning'
  ) return

  stage.value = 'ready'
  await nextTick()

  portalButton.value?.focus({ preventScroll: true })
}

function openDoor() {
  if (stage.value !== 'ready') return
  stage.value = 'opening'
}

async function finishOpening(event) {
  if (
    event.target !== event.currentTarget ||
    event.propertyName !== 'transform' ||
    stage.value !== 'opening'
  ) return

  stage.value = 'surprise'
  restorePageScroll()

  await nextTick()

  window.scrollTo({ top: 0, behavior: 'instant' })
  surpriseHeading.value?.focus({ preventScroll: true })
}

onMounted(() => {
  updateCharacterSize()

  window.addEventListener('resize', updateCharacterSize)

  resizeObserver = new ResizeObserver(updateCharacterSize)

  if (experienceElement.value) {
    resizeObserver.observe(experienceElement.value)
    resizeObserver.observe(experienceElement.value.closest('.birthday-page'))
  }
})

onBeforeUnmount(() => {
  cancelSelection()
  restorePageScroll()

  resizeObserver?.disconnect()
  cancelAnimationFrame(groundFrame)
  window.removeEventListener('resize', updateCharacterSize)
})
</script>

<template>
  <main class="birthday-page" :class="{ 'is-surprise': stage === 'surprise' }">
    <section
      v-if="stage !== 'surprise'"
      ref="experienceElement"
      class="experience"
      aria-label="Reto de cumpleaños"
      :inert="portalVisible"
    >
      <header class="welcome">
        <img
          class="golden-bow"
          src="/images/lazo.png"
          alt=""
          aria-hidden="true"
          draggable="false"
        />
      </header>

      <div class="game-layout">
        <section class="glass-card board-card" aria-label="Sopa de letras">
          <p class="board-instruction">
            Encuentra todas las palabras para abrir la puerta.
          </p>

          <div
            ref="gridElement"
            class="letter-grid"
            :style="{
              gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${SIZE}, minmax(0, 1fr))`,
            }"
            aria-label="Sopa de letras interactiva"
            @pointerdown="startSelection"
            @pointermove="moveSelection"
            @pointerup="finishSelection"
            @pointercancel="cancelSelection"
            @lostpointercapture="cancelSelection"
            @keydown.esc="clearKeyboardSelection"
          >
            <button
              v-for="(letter, index) in letters"
              :key="index"
              type="button"
              class="letter"
              :class="{
                'is-selecting': selectedCells.has(index),
                'is-found': foundCells.has(index),
              }"
              :data-index="index"
              :aria-label="`${letter}, fila ${Math.floor(index / SIZE) + 1}, columna ${index % SIZE + 1}`"
              @click="selectWithKeyboard(index, $event)"
            >
              {{ letter }}
            </button>
          </div>

          <p class="selection-message" role="status">
            {{ message || 'Desliza desde la primera hasta la última letra.' }}
          </p>
        </section>

        <div
          class="challenge-row"
          :class="{ 'has-companion': characterVisible }"
        >
          <aside class="glass-card challenge-card">
            <h1>Tu reto</h1>

            <ul class="word-list">
              <li
                v-for="word in words"
                :key="word"
                :class="{
                  'word-found': foundWords.includes(word),
                  'word-long': word.length > 9,
                }"
              >
                <span>{{ word }}</span>

                <span v-if="foundWords.includes(word)" aria-label="encontrada">
                  ✓
                </span>
              </li>
            </ul>

            <div class="progress-section">
              <p>{{ foundCount }} de {{ words.length }} palabras encontradas</p>

              <progress
                :value="foundCount"
                :max="words.length"
                aria-label="Palabras encontradas"
              />
            </div>

            <div class="locked-surprise">
              <div
                ref="smallDoor"
                class="secret-door"
                :class="{ 'is-unlocked': remaining === 0 }"
                aria-hidden="true"
              >
                <span class="door-lock">
                  {{ remaining === 0 ? '✦' : '🔒' }}
                </span>
              </div>

              <div class="locked-copy">
                <h2>
                  {{ remaining === 0 ? '¡Lo lograste!' : 'Sorpresa bloqueada' }}
                </h2>

                <p v-if="remaining > 0">
                  Faltan {{ remaining }}
                  {{ remaining === 1 ? 'palabra' : 'palabras' }}
                  para abrir la puerta.
                </p>

              </div>
            </div>
          </aside>

          <div
            v-show="characterVisible"
            class="coraline-companion"
            :style="{ '--character-width': `${characterWidth}px`, '--ground-offset': `${characterGroundOffset}px` }"
            aria-hidden="true"
          >
            <CoralineCompanion
              :src="CHARACTER_VIDEO"
              :active="characterVisible"
              @error="characterFailed = true"
              @ready="characterReady"
            />
          </div>
        </div>

        <div class="bracelet-decoration" aria-hidden="true">
          <img
            src="/images/pulsera.png"
            alt=""
            draggable="false"
          />
        </div>
      </div>
    </section>

    <section
      v-else
      class="birthday-surprise"
      aria-label="Tu sorpresa de cumpleaños"
    >
      <header class="surprise-heading">
        <h1 ref="surpriseHeading" tabindex="-1">
          ¡Feliz cumpleaños, flaquita!
        </h1>
        <p class="cake-subtitle">✦ Con cariño, tu pequeño dino ✦</p>
      </header>

      <BirthdayCake @extinguished="candlesExtinguished = true" />

      <div v-show="candlesExtinguished" class="birthday-media-row" :inert="!candlesExtinguished">
        <div class="bracelet-decoration surprise-bracelet" aria-hidden="true">
          <img src="/images/pulsera.png" alt="" draggable="false" />
        </div>
        <ExpandableMedia label="video" v-slot="{ open }">
          <div class="personal-video-section">
            <div v-if="!birthdayVideoReady && !birthdayVideoError" class="media-skeleton media-overlay" role="status" aria-label="Cargando video"></div>
            <p v-if="birthdayVideoError" class="media-error media-overlay">No se pudo cargar el video.</p>
            <video
              class="birthday-video"
              :src="BIRTHDAY_VIDEO"
              controls
              playsinline
              preload="auto"
              @click="open"
              @loadeddata="birthdayVideoReady = true"
              @error="birthdayVideoError = true"
            />
          </div>
        </ExpandableMedia>
        <ExpandableMedia label="recuerdos" v-slot="{ open, expanded }">
          <MemoriesCarousel :expanded="expanded" @expand="open" />
        </ExpandableMedia>
        <BirthdayAudio />
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="portalVisible"
        class="portal-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="portal-message"
      >
        <div class="portal-center">
          <button
            ref="portalButton"
            type="button"
            class="magic-door"
            :class="{
              'is-arriving': stage === 'summoning',
              'is-ready': stage === 'ready',
              'is-opening': stage === 'opening',
            }"
            :style="arrivalStyle"
            :disabled="stage !== 'ready'"
            aria-label="Abrir la puerta de tu sorpresa"
            @click="openDoor"
            @animationend="finishArrival"
            @keydown.tab.prevent
          >
            <span class="door-light" aria-hidden="true"></span>

            <span
              class="door-leaf"
              aria-hidden="true"
              @transitionend="finishOpening"
            >
              <span class="door-keyhole">✦</span>
              <span class="door-handle"></span>
            </span>
          </button>

          <p id="portal-message" class="portal-message" role="status">
            {{
              stage === 'summoning'
                ? ''
                : stage === 'opening'
                  ? 'Tu sorpresa te espera…'
                  : 'Toca la puerta para descubrir tu sorpresa'
            }}
          </p>
        </div>
      </div>
    </Teleport>
  </main>
  <span class="build-version" aria-label="Versión del despliegue" title="Versión generada al compilar (hora de México)">v{{ buildVersion }}</span>
  <button v-if="stage === 'playing'" type="button" class="preview-surprise-button" @click="previewSurprise">
    Entrar a la sorpresa
  </button>
</template>