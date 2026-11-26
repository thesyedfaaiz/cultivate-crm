const stack: symbol[] = []

/** Registers an open overlay so only the topmost one reacts to Escape. */
export function pushOverlay(id: symbol) {
  stack.push(id)
  return () => {
    const index = stack.lastIndexOf(id)
    if (index >= 0) stack.splice(index, 1)
  }
}

export function isTopOverlay(id: symbol) {
  return stack[stack.length - 1] === id
}
