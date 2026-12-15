const images = new Map<string, Promise<HTMLImageElement>>()
export function texture(name: string) {
  const cached = images.get(name)
  if (cached) return cached
  const image = new Image()
  image.src = './' + name
  const ready = image
    .decode()
    .then(() => image)
    .catch((e) => {
      images.delete(name)
      throw e
    })
  images.set(name, ready)
  if (images.size > 12) images.delete(images.keys().next().value!)
  return ready
}
