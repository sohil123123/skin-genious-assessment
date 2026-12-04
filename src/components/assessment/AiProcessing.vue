<template>
  <section ref="root" class="ai" aria-label="AI is analysing the scan">
    <div class="ai__main">
      <div class="ai__stage" aria-hidden="true">
        <span class="ai__halo" />
        <div class="ai__screen">
          <transition-group name="ai-fade">
            <img
              v-for="(photo, index) in photos"
              v-show="index === active"
              :key="photo.url"
              :src="photo.url"
              alt=""
            />
          </transition-group>
          <span class="ai__grid" />
          <span class="ai__beam" />
          <span v-if="photos[active]" class="ai__light">{{ photos[active].label }}</span>
        </div>
      </div>

      <div class="ai__text">
        <div class="ai__badge"><q-icon name="auto_awesome" size="16px" /> AI analysis</div>
        <div class="ai__title">AI is analysing the new scan</div>
        <div v-if="clientName" class="ai__client">
          Client: <strong>{{ clientName }}</strong>
        </div>

        <ul class="ai__steps" role="status" aria-live="polite">
          <li
            v-for="(step, index) in steps"
            :key="step"
            :class="{ 'is-done': index < steps.length - 1 }"
          >
            <q-icon
              v-if="index < steps.length - 1"
              name="check_circle"
              size="20px"
              color="positive"
            />
            <q-spinner v-else size="20px" color="deep-purple-5" />
            <span>{{ step }}</span>
          </li>
        </ul>

        <div class="ai__note">
          <span class="ai__time">{{ elapsed }}</span>
          This can take a few minutes. Please keep this page open.
        </div>
      </div>
    </div>

    <div class="ai__photos" aria-hidden="true">
      <div
        v-for="(photo, index) in photos"
        :key="photo.url"
        class="ai__photo"
        :class="{ 'is-active': index === active }"
      >
        <img :src="photo.url" alt="" />
        <span>{{ photo.label }}</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  clientName: { type: String, default: '' },
  // What is being done now. Earlier messages are shown as finished steps.
  message: { type: String, default: '' },
  // The photos that are analysed: [{ label: 'White', url }]
  photos: { type: Array, default: () => [] },
})

const steps = ref([])
watch(
  () => props.message,
  (message) => {
    if (message && !steps.value.includes(message)) steps.value.push(message)
  },
  { immediate: true },
)

// The AI reads all photos together: showing them in turn is only to show that it works.
const SECONDS_PER_PHOTO = 3
const seconds = ref(0)
const active = computed(() =>
  props.photos.length ? Math.floor(seconds.value / SECONDS_PER_PHOTO) % props.photos.length : 0,
)
const elapsed = computed(
  () => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`,
)

const root = ref(null)
const started = Date.now()
let timer = null
onMounted(() => {
  root.value.scrollIntoView({ block: 'center' })
  timer = setInterval(() => {
    seconds.value = Math.floor((Date.now() - started) / 1000)
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.ai {
  max-width: 860px;
  margin: 0 auto;
  padding: 36px 32px 28px;
  border: 1px solid #e0e7ff;
  border-radius: 24px;
  background:
    radial-gradient(circle at 18% 20%, rgba(99, 102, 241, 0.14), transparent 45%),
    radial-gradient(circle at 90% 90%, rgba(236, 72, 153, 0.1), transparent 45%), #fff;
}
.ai__main {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 48px;
}
.ai__stage {
  position: relative;
  flex: none;
  width: 240px;
  height: 300px;
  padding: 4px;
  overflow: hidden;
  border-radius: 26px;
  box-shadow: 0 14px 44px rgba(124, 58, 237, 0.32);
}
/* A light that runs around the photo */
.ai__halo {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 440px;
  height: 440px;
  margin: -220px 0 0 -220px;
  background: conic-gradient(#6366f1, #a855f7, #ec4899, #fbbf24, #22d3ee, #6366f1);
  animation: ai-turn 4s linear infinite;
}
.ai__screen {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 22px;
  background: #111827;
}
.ai__screen img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ai__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(199, 210, 254, 0.2) 1px, transparent 1px),
    linear-gradient(90deg, rgba(199, 210, 254, 0.2) 1px, transparent 1px);
  background-size: 24px 24px;
}
.ai__beam {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 90px;
  border-bottom: 2px solid #e9d5ff;
  background: linear-gradient(to bottom, rgba(168, 85, 247, 0), rgba(168, 85, 247, 0.5));
  box-shadow: 0 6px 18px rgba(216, 180, 254, 0.55);
  animation: ai-beam 3s linear infinite;
}
.ai__light {
  position: absolute;
  left: 10px;
  bottom: 10px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(17, 24, 39, 0.72);
  font-size: 12px;
  color: #fff;
}
.ai__text {
  flex: 0 1 400px;
  min-width: 0;
}
.ai__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: #ede9fe;
  font-size: 13px;
  font-weight: 600;
  color: #6d28d9;
}
.ai__title {
  margin: 12px 0 4px;
  font-size: 27px;
  font-weight: 700;
  line-height: 1.25;
  color: #6d28d9;
  background: linear-gradient(90deg, #4f46e5, #9333ea, #db2777, #9333ea, #4f46e5);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: ai-shine 5s linear infinite;
}
.ai__client {
  color: #4b5563;
}
.ai__steps {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 80px;
  margin: 22px 0;
  padding: 0;
  list-style: none;
  font-size: 16px;
  font-weight: 500;
  color: #312e81;
}
.ai__steps li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ai__steps .is-done {
  font-weight: 400;
  color: #5b5f77;
}
.ai__note {
  font-size: 13px;
  color: #5b5f77;
}
.ai__time {
  margin-right: 6px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #4338ca;
}
.ai__photos {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 84px);
  justify-content: center;
  gap: 14px;
  margin-top: 30px;
}
.ai__photo {
  font-size: 11px;
  line-height: 1.25;
  text-align: center;
  color: #5b5f77;
}
.ai__photo img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  margin-bottom: 6px;
  object-fit: cover;
  border-radius: 10px;
  background: #111827;
  opacity: 0.55;
  transition:
    opacity 0.4s,
    transform 0.4s,
    box-shadow 0.4s;
}
.ai__photo.is-active img {
  opacity: 1;
  transform: translateY(-4px);
  box-shadow:
    0 0 0 2px #fff,
    0 0 0 4px #a855f7,
    0 8px 20px rgba(168, 85, 247, 0.4);
}
.ai-fade-enter-active,
.ai-fade-leave-active {
  transition: opacity 0.6s;
}
.ai-fade-enter-from,
.ai-fade-leave-to {
  opacity: 0;
}
@keyframes ai-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes ai-beam {
  from {
    transform: translateY(-95px);
  }
  to {
    transform: translateY(300px);
  }
}
@keyframes ai-shine {
  to {
    background-position: -200% 0;
  }
}
@media (max-width: 699px) {
  .ai {
    padding: 20px 14px;
  }
  .ai__main {
    flex-direction: column;
    gap: 20px;
  }
  .ai__stage {
    width: 176px;
    height: 220px;
  }
  .ai__text {
    flex: none;
    width: 100%;
    text-align: center;
  }
  .ai__title {
    font-size: 22px;
  }
  .ai__steps {
    width: fit-content;
    margin: 16px auto;
    font-size: 15px;
    text-align: left;
  }
  .ai__photos {
    gap: 8px;
    margin-top: 20px;
  }
  .ai__photo {
    font-size: 10px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ai__halo,
  .ai__beam,
  .ai__title {
    animation: none;
  }
  .ai__beam {
    display: none;
  }
  .ai__photo img,
  .ai-fade-enter-active,
  .ai-fade-leave-active {
    transition: none;
  }
}
</style>
