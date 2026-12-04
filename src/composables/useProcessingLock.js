import { onBeforeUnmount, onMounted } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { Notify } from 'quasar'

/**
 * Keeps the page open while the AI works: its answer is lost when the page is left.
 * `processing` is the page's own ref, so the page can go on as soon as it sets it to false.
 */
export function useProcessingLock(processing) {
  const stay = () => {
    if (!processing.value) return true
    Notify.create({
      type: 'warning',
      message: 'AI is still analysing the scan. Please wait until it is finished.',
      timeout: 4000,
    })
    return false
  }
  onBeforeRouteLeave(stay)
  onBeforeRouteUpdate(stay)

  const warnOnClose = (event) => {
    if (processing.value) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', warnOnClose))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', warnOnClose))
}
