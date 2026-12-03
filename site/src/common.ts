export type DownloadResult = {
  type: 'blob'
  url: string
  fileName: string
}

export function ensureStatusElement(form: HTMLFormElement): void {
  const parent = form.parentElement
  if (!parent) return
  const resultBlock = parent.querySelector('.result-block') || parent
  if (!resultBlock.querySelector('.tool-status')) {
    const status = document.createElement('p')
    status.className = 'tool-status'
    status.setAttribute('aria-live', 'polite')
    status.hidden = true
    resultBlock.appendChild(status)
  }
}

export function setFormStatus(form: HTMLFormElement, message: string, isError = false): void {
  const block = form.parentElement
  const status = block?.querySelector<HTMLElement>('.tool-status')
  if (!status) return
  status.textContent = message
  status.hidden = false
  status.style.color = isError ? '#b91c1c' : '#166534'
  status.style.fontWeight = '600'
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsDataURL(file)
  })
}

export function dataUrlToFile(dataUrl: string, fileName: string): File {
  const [header, content] = dataUrl.split(',')
  const mimeMatch = header.match(/data:(.*?);base64/)
  const mime = mimeMatch?.[1] || 'application/octet-stream'
  const binary = atob(content || '')
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new File([bytes], fileName, { type: mime })
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: string, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to generate the output file.'))
        return
      }
      resolve(blob)
    }, format, quality)
  })
}

export function createDownloadResult(blob: Blob | ArrayBuffer | Uint8Array, fileName: string): DownloadResult {
  const output = blob instanceof Blob
    ? blob
    : new Blob([blob instanceof Uint8Array ? blob : new Uint8Array(blob)])
  return { type: 'blob', url: URL.createObjectURL(output), fileName }
}

export function getFileExtension(name: string, fallback = 'mp4'): string {
  if (!name) return fallback
  const parts = name.split('.')
  return parts.length > 1 ? String(parts.pop()).toLowerCase() : fallback
}

export function getBaseName(name: string, fallback = 'image'): string {
  const cleaned = name.split('.')
  cleaned.pop()
  return cleaned.join('.') || fallback
}

export function formatToExtension(format: string): string {
  if (format === 'image/png') return 'png'
  if (format === 'image/webp') return 'webp'
  return 'jpg'
}

export function getNumber(form: HTMLFormElement, id: string, fallback: number): number {
  const field = form.querySelector<HTMLInputElement>(`#${id}`)
  const value = field ? Number(field.value) : fallback
  return Number.isFinite(value) ? value : fallback
}

export function getRangeValue(form: HTMLFormElement): number {
  const range = form.querySelector<HTMLInputElement>('input[type="range"]')
  return range ? Number(range.value) : 0.8
}
