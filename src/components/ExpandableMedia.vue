<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'

const props = defineProps({ label: { type: String, required: true } })
const expanded = ref(false)
const dialog = ref(null)
const destination = ref(null)
let previousOverflow = ''

async function open() {
  if (expanded.value) return
  previousOverflow = document.body.style.overflow
  expanded.value = true
  await nextTick()
  dialog.value.showModal()
  document.body.style.overflow = 'hidden'
}

function close() {
  dialog.value?.close()
  expanded.value = false
  document.body.style.overflow = previousOverflow
}

onBeforeUnmount(() => {
  if (expanded.value) document.body.style.overflow = previousOverflow
})
</script>

<template>
  <section class="expandable-media">
    <Teleport :to="destination || 'body'" :disabled="!expanded">
      <div class="expandable-content" :class="{ 'is-expanded': expanded }">
        <slot :open="open" :expanded="expanded" />
      </div>
    </Teleport>
    <button v-if="props.label !== 'recuerdos'" class="expand-media-button" type="button" @click="open">
      Ampliar {{ props.label }} ⤢
    </button>
    <Teleport to="body">
      <dialog ref="dialog" class="media-dialog" :class="{ 'memories-dialog': props.label === 'recuerdos' }" :aria-label="props.label" @cancel.prevent="close" @click="event => { if (event.target === dialog) close() }">
        <button type="button" class="close-media-button" aria-label="Cerrar vista ampliada" @click="close">✕</button>
        <div ref="destination"></div>
      </dialog>
    </Teleport>
  </section>
</template>

<style scoped>
.expandable-media { min-width: 0; }
.expandable-content { min-width: 0; }
.expand-media-button, .close-media-button {
  border: 1px solid #cba5dc80;
  border-radius: 999px;
  background: #302048;
  color: #fff2d5;
  font: 700 0.9rem 'Nunito', sans-serif;
  cursor: pointer;
  padding: 10px 18px;
}
.expand-media-button { margin-top: 16px; }
.media-dialog {
  width: min(100% - 24px, 1100px);
  max-height: 92svh;
  padding: 56px clamp(12px, 3vw, 32px) 24px;
  border: 1px solid #cba5dc80;
  border-radius: 22px;
  background: #1b103d;
  color: #fff2d5;
  text-align: center;
  overflow: auto;
}
.memories-dialog {
  width: min(94vw, 1000px);
  max-height: 88svh;
  padding: 48px 8px 12px;
  border: 0;
  border-radius: 0;
  background: transparent;
  overflow: visible;
}
.media-dialog::backdrop { background: #09051ce8; backdrop-filter: blur(8px); }
.close-media-button { position: absolute; right: 12px; top: 10px; }
button:focus-visible { outline: 2px solid #ffe08a; outline-offset: 3px; }
</style>
