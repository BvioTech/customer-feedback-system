<template>
  <span ref="container" class="image-attachment">
    <button type="button" class="image-thumb" :disabled="!src && !failed"
      :aria-label="(failed ? '重新加载图片：' : '查看大图：') + file.name"
      @click="failed ? retry++ : expanded = true">
      <template v-if="src && !failed">
        <img :src="src" alt="" @error="failed = true" />
        <span class="expand-image" aria-hidden="true"><el-icon><FullScreen /></el-icon></span>
      </template>
      <span v-else>{{ failed ? '重新加载图片' : '加载图片…' }}</span>
    </button>
    <el-dialog v-model="expanded" :title="file.name" class="attachment-preview image-lightbox"
      width="fit-content" align-center append-to-body destroy-on-close>
      <div class="image-canvas">
        <img v-if="expanded" class="full-image" :src="src" :alt="file.name" />
      </div>
    </el-dialog>
  </span>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { FullScreen } from '@element-plus/icons-vue'
import { useIntersectionObserver } from '@vueuse/core'
import type { MaterialFile } from './materials'
import { readMaterial } from './api'
const props = defineProps<{ file: MaterialFile }>()
const container = ref<HTMLElement>()
const visible = ref(false), expanded = ref(false), src = ref(''), failed = ref(false), retry = ref(0)
const observer = useIntersectionObserver(container, entries => {
  if (entries.some(entry => entry.isIntersecting)) {
    visible.value = true
    observer.stop()
  }
}, { rootMargin: '160px' })
watch([visible, () => 'id' in props.file ? props.file.id : props.file, retry], async ([show], _, cleanup) => {
  expanded.value = false
  failed.value = false
  src.value = ''
  if (!show) return
  const controller = new AbortController()
  let objectUrl = ''
  cleanup(() => {
    controller.abort()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  })
  try {
    const blob = await readMaterial(props.file, controller.signal)
    if (controller.signal.aborted) return
    objectUrl = URL.createObjectURL(blob)
    src.value = objectUrl
  } catch {
    if (!controller.signal.aborted) failed.value = true
  }
})
</script>
<style scoped>
.image-attachment { display: inline-flex; vertical-align: middle }
.image-thumb {
  position: relative;
  width: clamp(72px, 12vw, 128px); height: 84px; overflow: hidden;
  border: 1px solid var(--el-border-color); border-radius: 6px;
  background: var(--el-fill-color-light); color: var(--el-text-color-secondary);
  font: inherit; font-size: 12px; padding: 0; cursor: zoom-in;
}
.image-thumb:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px }
.image-thumb img { display: block; width: 100%; height: 100%; object-fit: contain }
.image-canvas { display: grid; place-items: center; min-width: 0; padding: 6px; background: var(--el-fill-color-light); }
.full-image { display: block; max-width: 100%; max-height: calc(100dvh - 116px); object-fit: contain; }

.expand-image {
  position: absolute;
  inset: auto 6px 6px auto;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  color: #fff;
  background: rgb(22 22 32 / 70%);
  pointer-events: none;
}
@media (hover: hover) {
  .expand-image { opacity: 0; }
  .image-thumb:hover .expand-image, .image-thumb:focus-visible .expand-image { opacity: 1; }
}
</style>
