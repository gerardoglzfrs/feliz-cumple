import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dragPath } from './wordSelection.js'

test('permite desviación del dedo en trazos horizontales y verticales', () => {
  assert.deepEqual(dragPath(30, 2.65, 7.1, 14), [30, 31, 32, 33, 34, 35])
  assert.deepEqual(dragPath(30, 7.1, 2.65, 14), [30, 44, 58, 72, 86, 100])
})
test('ajusta diagonales y permite seleccionar en sentido inverso', () => {
  assert.deepEqual(dragPath(30, 5.2, 4.7, 14), [30, 45, 60, 75])
  assert.deepEqual(dragPath(75, 2.1, 2.3, 14), [75, 60, 45, 30])
})
test('tolera soltar junto al borde sin salir del tablero', () => {
  assert.deepEqual(dragPath(11, 0.2, 14.1, 14), [11, 12, 13])
  assert.deepEqual(dragPath(11, 0, 15, 14), [])
  assert.deepEqual(dragPath(2, -0.9, 2, 14), [2])
})
test('un toque o movimiento mínimo no selecciona otras letras', () => {
  assert.deepEqual(dragPath(30, 2.1, 2.2, 14), [30])
})
