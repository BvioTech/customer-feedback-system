export * from '../../../../shared/feedback/materials.ts'
import type { MaterialFile } from '../../../../shared/feedback/materials.ts'

export function isImageAttachment(file: MaterialFile) {
  if (/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type)) return true
  return (!file.type || file.type === 'application/octet-stream') && /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(file.name)
}
