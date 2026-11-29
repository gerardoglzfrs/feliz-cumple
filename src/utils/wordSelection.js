// Coordenadas en celdas, con el centro de la primera celda en (0, 0).
export function dragPath(start, row, col, size) {
  const tolerance = 0.75
  if (row < -0.5 - tolerance || col < -0.5 - tolerance ||
      row > size - 0.5 + tolerance || col > size - 0.5 + tolerance) return []

  const startRow = Math.floor(start / size)
  const startCol = start % size
  const dy = row - startRow
  const dx = col - startCol
  if (Math.hypot(dx, dy) < 0.5) return [start]

  let best = null
  let bestProjection = -Infinity
  for (const dr of [-1, 0, 1]) {
    for (const dc of [-1, 0, 1]) {
      if (!dr && !dc) continue
      const projection = (dy * dr + dx * dc) / Math.hypot(dr, dc)
      if (projection > bestProjection) {
        bestProjection = projection
        best = [dr, dc]
      }
    }
  }
  const [dr, dc] = best
  let steps = Math.max(0, Math.round((dy * dr + dx * dc) / (dr * dr + dc * dc)))
  if (dr) steps = Math.min(steps, dr > 0 ? size - 1 - startRow : startRow)
  if (dc) steps = Math.min(steps, dc > 0 ? size - 1 - startCol : startCol)
  return Array.from({ length: steps + 1 }, (_, i) => (startRow + dr * i) * size + startCol + dc * i)
}
