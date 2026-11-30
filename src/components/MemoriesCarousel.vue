<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'

defineProps({ expanded: Boolean })
const emit = defineEmits(['expand'])

const photoFiles = [
  'foto2.jpeg',
  'foto01.jpg',
  'foto1.jpeg',
  'foto12.jpg',
  ...Array.from({ length: 10 }, (_, index) => `foto${index + 3}.jpeg`),
  ...Array.from({ length: 5 }, (_, index) => `foto${index + 13}.jpg`),
]

const photos = photoFiles.map((file, index) => ({
  src: `/images/likes/${file}`,
  alt: `Nuestro recuerdo ${index + 1}`,
}))

const activeIndex = ref(0)
const photoRatios = ref({})
const photoStates = ref({})

let swipeStart = null
let activePointer = null
let dragStage = null
let dragFrame = null
let dragX = 0
let horizontalDrag = false

function moveSwipe(event) {
  if (event.pointerId !== activePointer || !swipeStart) return
  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y
  if (!horizontalDrag) {
    if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return
    horizontalDrag = true
    dragStage.classList.add('is-dragging')
  }
  dragX = dx * 0.8
  if (dragFrame === null) {
    dragFrame = requestAnimationFrame(() => {
      dragFrame = null
      dragStage?.style.setProperty('--drag-x', `${dragX}px`)
    })
  }
}

onBeforeUnmount(cancelSwipe)

const slides = computed(() =>
  photos.map((photo, index) => {
    let offset = (
      index - activeIndex.value + photos.length
    ) % photos.length

    if (offset > photos.length / 2) {
      offset -= photos.length
    }

    const distance = Math.abs(offset)

    return {
      ...photo,
      index,
      offset,
      visible: distance <= 2,
      style: {
        '--offset': offset,
        '--photo-ratio': photoRatios.value[index] || 1,
        '--scale': distance === 0 ? 1 : distance === 1 ? 0.82 : 0.66,
        '--angle': `${offset * -10}deg`,
        '--opacity': distance === 0 ? 1 : distance === 1 ? 0.85 : 0.55,
        zIndex: 10 - distance,
      },
    }
  }),
)

function goTo(index) {
  activeIndex.value = (
    index + photos.length
  ) % photos.length
}

function startSwipe(event) {
  if (!event.isPrimary || event.button !== 0) return

  if (activePointer !== null) return
  activePointer = event.pointerId
  dragStage = event.currentTarget
  horizontalDrag = false

  swipeStart = {
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
  }

  event.currentTarget.setPointerCapture(event.pointerId)
}

function finishSwipe(event) {
  if (
    event.pointerId !== activePointer ||
    !swipeStart
  ) return

  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y

  const elapsed = Math.max(1, performance.now() - swipeStart.time)
  const threshold = Math.min(35, dragStage.clientWidth * 0.12)
  const swiped = Math.abs(dx) > Math.abs(dy) &&
    (Math.abs(dx) >= threshold || (Math.abs(dx) > 10 && Math.abs(dx) / elapsed > 0.35))
  cancelSwipe()

  if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
    emit('expand')
    return
  }
  if (!swiped) return

  goTo(activeIndex.value + (dx < 0 ? 1 : -1))
}

function cancelSwipe() {
  if (dragFrame !== null) cancelAnimationFrame(dragFrame)
  dragFrame = null
  const stage = dragStage
  const pointer = activePointer
  swipeStart = null
  activePointer = null
  horizontalDrag = false
  dragStage = null
  stage?.classList.remove('is-dragging')
  stage?.style.setProperty('--drag-x', '0px')
  if (pointer !== null && stage?.hasPointerCapture(pointer)) stage.releasePointerCapture(pointer)
}
</script>

<template>
  <section class="memories" :class="{ 'memories-expanded': expanded }" aria-label="Los mejores recuerdos">


    <div
      class="memories-carousel"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Nuestros recuerdos"
    >
      <div
        class="memories-stage"
        tabindex="0"
        aria-label="Fotografías. Desliza o usa las flechas del teclado."
        @pointerdown="startSwipe"
        @pointermove="moveSwipe"
        @pointerup="finishSwipe"
        @pointercancel="cancelSwipe"
        @lostpointercapture="cancelSwipe"
        @keydown.enter.prevent="emit('expand')"
        @keydown.space.prevent="emit('expand')"
        @keydown.left.prevent="goTo(activeIndex - 1)"
        @keydown.right.prevent="goTo(activeIndex + 1)"
      >
        <figure
          v-for="slide in slides"
          :key="slide.src"
          class="memory-slide"
          :class="{
            'is-active': slide.offset === 0,
            'is-hidden': !slide.visible,
          }"
          :style="slide.style"
          :aria-hidden="slide.offset !== 0"
          role="group"
          aria-roledescription="diapositiva"
          :aria-label="`${slide.index + 1} de ${photos.length}`"
        >
          <div v-if="!photoStates[slide.index]" class="media-skeleton media-overlay" role="status" aria-label="Cargando foto"></div>
          <p v-if="photoStates[slide.index] === 'error'" class="media-error media-overlay">No se pudo cargar la foto.</p>
          <img
            :src="slide.src"
            @load="photoRatios[slide.index] = $event.target.naturalWidth / $event.target.naturalHeight; photoStates[slide.index] = 'ready'"
            @error="photoStates[slide.index] = 'error'"
            :alt="slide.alt"
            loading="eager"
            decoding="async"
            draggable="false"
          />
        </figure>
      </div>

      <div class="memories-controls">
        <button
          type="button"
          class="memory-nav"
          aria-label="Foto anterior"
          @click="goTo(activeIndex - 1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m14 6-6 6 6 6" />
          </svg>
        </button>

        <p class="memory-counter" aria-live="polite" aria-atomic="true">
          {{ activeIndex + 1 }}
          <span>/ {{ photos.length }}</span>
        </p>

        <button
          type="button"
          class="memory-nav"
          aria-label="Foto siguiente"
          @click="goTo(activeIndex + 1)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m10 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      <div v-if="expanded" class="memory-dots" aria-label="Elegir una foto">
        <button
          v-for="(_, index) in photos"
          :key="index"
          type="button"
          class="memory-dot"
          :class="{ 'is-active': activeIndex === index }"
          :aria-label="`Ver foto ${index + 1}`"
          :aria-current="activeIndex === index ? 'true' : undefined"
          @click="goTo(index)"
        >
          <span></span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.memories {
  margin-top: 36px;
  padding-top: 32px;
  border-top: 1px solid #cba5dc35;
  text-align: center;
}

.memories-heading {
  max-width: 620px;
  margin: 0 auto 16px;
}

.memories-star {
  display: block;
  margin-bottom: 12px;
  color: #ffe08a;
  font-size: 1.5rem;
}

.memories-heading h2 {
  margin: 0 0 12px;
  color: #fff2d5;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(2rem, 5vw, 3rem);
  line-height: 1.1;
}

.memories-heading p {
  margin: 0;
  color: #e7dcef;
  font-size: 1rem;
  line-height: 1.75;
}

.memories-carousel {
  min-width: 0;
}

/* Foto central y tarjetas escalonadas detrás */
.memories-stage {
  --card-height: clamp(260px, 44svh, 420px);
  --card-step: clamp(55px, 12vw, 115px);

  position: relative;
  height: calc(var(--card-height) + 48px);
  overflow: hidden;
  perspective: 1000px;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}

.memories-stage:active {
  cursor: grabbing;
}

.memory-slide {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(54%, 340px);
  height: var(--card-height);
  margin: 0;
  padding: 7px;
  overflow: hidden;
  border: 1px solid #cba5dc75;
  border-radius: 18px;
  background: #160d30;
  box-shadow: 0 12px 26px #06031160;
  opacity: var(--opacity);

  transform:
    translate3d(calc(-50% + var(--offset) * var(--card-step) + var(--drag-x, 0px)), -50%, 0)
    scale(var(--scale))
    rotateY(var(--angle));

  transition:
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 200ms ease;
}

.memory-slide:not(.is-active) img {
  filter: blur(2px);
}
.memory-slide:not(.is-hidden) {
  will-change: transform, opacity;
  backface-visibility: hidden;
}
.memories-stage.is-dragging .memory-slide { transition: none; }
.memories-stage.is-dragging { cursor: grabbing; }

.memory-slide.is-active {
  filter: none;
  border-color: #f0cf93;
  box-shadow:
    0 15px 35px #06031175,
    0 0 20px #c192df20;
}

.memory-slide.is-hidden {
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
}

.memory-slide img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 11px;
  object-fit: contain;
  background: #0d0822;
  pointer-events: none;
}

.memories-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 22px;
}

.memory-nav {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid #cba5dc80;
  border-radius: 50%;
  background: #ffffff08;
  color: #fff2d5;
  cursor: pointer;
  transition: background-color 180ms ease;
}

.memory-nav svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.memory-counter {
  min-width: 64px;
  margin: 0;
  color: #ffe3a3;
  font-size: 1rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.memory-counter span {
  color: #d5c5e2;
  font-weight: 400;
}

.memory-dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 8px;
}

.memory-dot {
  display: grid;
  place-items: center;
  width: 28px;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.memory-dot span {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #b69bc55c;
  transition:
    width 180ms ease,
    background-color 180ms ease;
}

.memory-dot.is-active span {
  width: 18px;
  background: #ffe3a3;
}

.memory-nav:focus-visible,
.memory-dot:focus-visible,
.memories-stage:focus-visible {
  outline: 2px solid #ffe3a3;
  outline-offset: 3px;
}

@media (hover: hover) {
  .memory-nav:hover {
    background: #a467ca40;
  }
}

@media (max-width: 700px) {
  .memories {
    margin-top: 28px;
    padding-top: 24px;
  }

  .memories-heading p {
    line-height: 1.6;
  }

  .memories-stage {
    --card-height: clamp(240px, 40svh, 340px);
    --card-step: clamp(45px, 14vw, 75px);
  }

  .memory-slide {
    width: 66%;
    padding: 5px;
    border-radius: 14px;
  }

  .memory-slide img {
    border-radius: 9px;
  }

  .memory-dot {
    width: 24px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .memory-slide,
  .memory-nav,
  .memory-dot span {
    transition: none;
  }
}
</style>
<style scoped>
.memories { margin: 0; padding: 0; border: 0; }
.memories-stage {
  --card-height: var(--media-height, 340px);
  --card-step: clamp(26px, 5vw, 75px);
  height: var(--card-height);
  cursor: zoom-in;
}
.memory-slide { width: 80%; }
.memories-controls { margin-top: 16px; gap: clamp(8px, 2vw, 22px); }
.memory-counter { min-width: 48px; }
.memory-dots {
  display: flex;
  flex-wrap: nowrap;
  width: 100%;
  max-width: 380px;
  margin: 8px auto 0;
}
.memory-dot {
  flex: 1 1 0;
  min-width: 0;
  max-width: 28px;
  width: auto;
  height: 32px;
}
.memory-dot span { width: 5px; max-width: 100%; }
.memory-dot.is-active span { width: min(14px, 100%); }
.memories-expanded .memories-stage {
  --card-height: min(52svh, 560px);
  --card-step: clamp(45px, 12vw, 160px);
  height: calc(var(--card-height) + 24px);
  cursor: grab;
}
.memories-expanded .memory-slide {
  width: min(72%, calc(min(52svh, 560px) * var(--photo-ratio)));
  height: auto;
  aspect-ratio: var(--photo-ratio);
  max-height: min(52svh, 560px);
}
.memories-expanded .memory-slide img { width: 100%; height: 100%; object-fit: contain; }
</style>
