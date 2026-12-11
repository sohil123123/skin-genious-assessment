<template>
  <div class="scan-loader" role="status" aria-live="polite">
    <div class="scan-loader__top">
      <div class="scan-loader__orb" aria-hidden="true">
        <span class="scan-loader__ring" />
        <span class="scan-loader__ring is-late" />
        <q-icon :name="text.icon" size="40px" color="white" />
      </div>

      <div class="scan-loader__text">
        <div class="scan-loader__title">{{ text.title }}</div>
        <div class="scan-loader__hint">{{ text.hint }}</div>
        <ol v-if="step >= 0" class="scan-loader__steps">
          <li
            v-for="(name, index) in STEPS"
            :key="name"
            :class="{ 'is-done': index < step, 'is-now': index === step }"
          >
            <q-icon v-if="index < step" name="check_circle" size="20px" color="positive" />
            <span v-else class="scan-loader__number">{{ index + 1 }}</span>
            {{ name }}
          </li>
        </ol>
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
    icon: 'photo_camera',
  },
  fetch: { title: 'Getting the photos', hint: 'The client can relax now.', icon: 'download' },
  save: {
    title: 'Saving the photos',
    hint: 'Almost done. Please keep this page open.',
    icon: 'cloud_upload',
  },
  remove: {
    title: 'Preparing the new scan',
    hint: 'Please keep this page open.',
    icon: 'autorenew',
  },
}
const text = computed(() => TEXTS[props.stage] || TEXTS.fetch)

// Where staff are: a pull of the last photos starts at "Get photos".
const STEPS = ['Scan', 'Get photos', 'Save']
const step = computed(() => ['capture', 'fetch', 'save'].indexOf(props.stage))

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
.scan-loader__orb {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  border-radius: 50%;
  background: linear-gradient(135deg, #8b5cf6, #6366f1 55%, #ec4899);
  box-shadow: 0 10px 26px rgba(124, 58, 237, 0.35);
}
.scan-loader__ring {
  position: absolute;
  inset: -6px;
  border: 2px solid rgba(139, 92, 246, 0.45);
  border-radius: 50%;
  animation: scan-ring 2.4s ease-out infinite;
}
.scan-loader__ring.is-late {
  animation-delay: 1.2s;
}
.scan-loader__steps {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
  font-size: 13px;
  color: #9ca3af;
}
.scan-loader__steps li {
  display: flex;
  align-items: center;
  gap: 6px;
}
.scan-loader__steps li.is-done {
  color: #15803d;
}
.scan-loader__steps li.is-now {
  font-weight: 600;
  color: #5b21b6;
}
.scan-loader__number {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border: 2px solid #d1d5db;
  border-radius: 50%;
  font-size: 11px;
}
.is-now .scan-loader__number {
  border-color: #7c3aed;
  background: #7c3aed;
  color: #fff;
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
@keyframes scan-ring {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.35);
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
  .scan-loader__orb {
    width: 64px;
    height: 64px;
  }
  .scan-loader__orb .q-icon {
    font-size: 28px !important;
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
  .scan-loader__ring,
  .scan-loader__frame.is-empty,
  .scan-loader__frame img {
    animation: none;
  }
}
</style>
