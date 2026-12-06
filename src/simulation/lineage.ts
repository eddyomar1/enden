import type { Entity } from './world.ts'

export function nextLivingDescendant(entities: Record<number, Entity>, current: number, root = current): Entity | undefined {
  const children = new Map<number, Entity[]>()
  for (const entity of Object.values(entities)) {
    for (const parent of entity.parents ?? []) {
      const siblings = children.get(parent) ?? []
      siblings.push(entity)
      children.set(parent, siblings)
    }
  }

  function closestLiving(ancestor: number) {
    const visited = new Set([ancestor])
    let frontier = [ancestor]
    while (frontier.length > 0) {
      const next: number[] = []
      let oldest: Entity | undefined
      for (const id of frontier) {
        for (const child of children.get(id) ?? []) {
          if (visited.has(child.id)) continue
          visited.add(child.id)
          next.push(child.id)
          if (child.died === null && (!oldest || child.born < oldest.born || (child.born === oldest.born && child.id < oldest.id))) {
            oldest = child
          }
        }
      }
      if (oldest) return oldest
      frontier = next
    }
  }

  return closestLiving(current) ?? (current === root ? undefined : closestLiving(root))
}
