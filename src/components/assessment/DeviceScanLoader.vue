<template>
  <div class="scan-loader" role="status" aria-live="polite">
    <div class="scan-loader__top">
      <div class="scan-loader__face" :class="{ 'is-scanning': stage === 'capture' }">
        <svg viewBox="0 0 100 120" fill="none" aria-hidden="true">
          <path
            class="scan-loader__outline"
            d="M50 8C28 8 18 25 18 47c0 12 3 23 8 33 6 13 14 31 24 31s18-18 24-31c5-10 8-21 8-33C82 25 72 8 50 8Z"
          />
          <path
            class="scan-loader__detail"
            d="M31 50q7 5 14 0M55 50q7 5 14 0M50 54l-4 18q4 3 8 0M40 87q10 6 20 0"
          />
        </svg>
        <span v-if="stage === 'capture'" class="scan-loader__beam" />
      </div>

      <div class="scan-loader__text">
        <div class="scan-loader__title">{{ text.title }}</div>
        <div class="scan-loader__hint">{{ text.hint }}</div>
        <div class="scan-loader__status">
          <span>{{ message }}</span>
          <span v-if="stage === 'capture'" class="scan-loader__time">{{ elapsed }}</span>
        </div>
        <q-linear-progress
          :value="progress"
          :indeterminate="!progress"
          rounded
          size="8px"
          color="deep-purple-5"
          track-color="deep-purple-1"
        />
      </div>
    </div>

    <div v-if="stage !== 'remove'" class="scan-loader__photos">
      <div v-for="light in lights" :key="light.name" class="scan-loader__photo">
        <div class="scan-loader__frame" :class="{ 'is-empty': !light.photo }">
          <img v-if="light.photo" :src="light.photo.url" :alt="light.label" />
          <q-icon
            v-if="light.photo?.saved"
            class="scan-loader__saved"
            name="check_circle"
            size="22px"
            color="positive"
          />
        </div>
        <div class="scan-loader__label">{{ light.label }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  // capture | fetch | save | remove
  stage: { type: String, required: true },
  message: { type: String, default: '' },
  // 0 shows a moving bar: how long the scanner takes is not known.
  progress: { type: Number, default: 0 },
  // The lights of the scanner: [{ name: 'white', label: 'White' }]
  expected: { type: Array, default: () => [] },
  // Photos that have arrived: [{ name: 'white', label, url, saved }]
  photos: { type: Array, default: () => [] },
})

const TEXTS = {
  capture: {
    title: 'Scanning the face',
    hint: 'Ask the client to keep the eyes closed and stay still.',
  },
  fetch: { title: 'Getting the photos', hint: 'The client can relax now.' },
  save: { title: 'Saving the photos', hint: 'Please keep this page open.' },
  remove: { title: 'Preparing the new scan', hint: 'Please keep this page open.' },
}
const text = computed(() => TEXTS[props.stage] || TEXTS.fetch)

const lights = computed(() => {
  const arrived = props.photos.filter(
    (photo) => !props.expected.some((light) => light.name === photo.name),
  )
  return [...props.expected, ...arrived].map((light) => ({
    ...light,
    photo: props.photos.find((photo) => photo.name === light.name),
  }))
})

const seconds = ref(0)
const elapsed = computed(
  () => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`,
)
let started = Date.now()
let timer = null
watch(
  () => props.stage,
  () => {
    started = Date.now()
    seconds.value = 0
  },
)
onMounted(() => {
  timer = setInterval(() => {
    seconds.value = Math.floor((Date.now() - started) / 1000)
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.scan-loader {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 22px;
  padding: 20px 24px;
  border-radius: 14px;
  background: linear-gradient(160deg, #ffffff 0%, #f5f3ff 100%);
}
.scan-loader__top {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 28px;
}
.scan-loader__face {
  position: relative;
  flex: none;
  width: 104px;
  height: 125px;
  overflow: hidden;
}
.scan-loader__face svg {
  width: 100%;
  height: 100%;
}
.scan-loader__outline {
  stroke: #6366f1;
  stroke-width: 2.5;
  fill: #eef2ff;
}
.scan-loader__detail {
  stroke: #a5b4fc;
  stroke-width: 2;
  stroke-linecap: round;
}
.scan-loader__beam {
  position: absolute;
  left: 4%;
  right: 4%;
  top: 0;
  height: 34px;
  border-bottom: 2px solid #a855f7;
  background: linear-gradient(to bottom, rgba(168, 85, 247, 0), rgba(168, 85, 247, 0.28));
  animation: scan-beam 2.4s ease-in-out infinite alternate;
}
.scan-loader__text {
  flex: 0 1 380px;
  min-width: 0;
}
.scan-loader__title {
  font-size: 20px;
  font-weight: 600;
  color: #312e81;
}
.scan-loader__hint {
  margin-bottom: 14px;
  color: #5b5f77;
}
.scan-loader__status {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
  font-size: 13px;
  color: #4b5563;
}
.scan-loader__time {
  font-variant-numeric: tabular-nums;
}
.scan-loader__photos {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 92px);
  justify-content: center;
  gap: 12px;
}
.scan-loader__frame {
  position: relative;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border-radius: 10px;
  background: #111827;
}
.scan-loader__frame.is-empty {
  border: 1px dashed #c4b5fd;
  background: linear-gradient(100deg, #f5f3ff 40%, #ffffff 50%, #f5f3ff 60%);
  background-size: 250% 100%;
  animation: scan-shimmer 1.6s linear infinite;
}
.scan-loader__frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: scan-arrive 0.35s ease-out;
}
.scan-loader__saved {
  position: absolute;
  right: 5px;
  bottom: 5px;
  border-radius: 50%;
  background: #fff;
}
.scan-loader__label {
  margin-top: 5px;
  font-size: 11px;
  line-height: 1.25;
  text-align: center;
  color: #5b5f77;
}
@keyframes scan-beam {
  from {
    transform: translateY(-20px);
  }
  to {
    transform: translateY(96px);
  }
}
@keyframes scan-shimmer {
  from {
    background-position: 120% 0;
  }
  to {
    background-position: -120% 0;
  }
}
@keyframes scan-arrive {
  from {
    opacity: 0;
    transform: scale(0.92);
  }
}
@media (max-width: 599px) {
  .scan-loader {
    gap: 14px;
    padding: 14px 10px;
  }
  .scan-loader__top {
    gap: 12px;
  }
  .scan-loader__face {
    width: 66px;
    height: 80px;
  }
  .scan-loader__title {
    font-size: 17px;
  }
  .scan-loader__photos {
    gap: 6px;
  }
  .scan-loader__label {
    font-size: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .scan-loader__beam,
  .scan-loader__frame.is-empty,
  .scan-loader__frame img {
    animation: none;
  }
}
</style>
