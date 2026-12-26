<template>
  <section ref="root" class="ai" aria-label="AI is analysing the scan">
    <div class="ai__main">
      <div class="ai__stage" aria-hidden="true">
        <transition name="ai-fade" mode="out-in">
          <div v-if="moment.look" :key="moment.index" class="ai__look">
            <div
              class="ai__photo"
              :style="{
                backgroundImage: `url(${moment.look.photo.url})`,
                '--x': `${moment.look.area.x}%`,
                '--y': `${moment.look.area.y}%`,
              }"
            />
            <span class="ai__ring" />
          </div>
          <div v-else key="all" class="ai__look">
            <div class="ai__photo is-whole" :style="{ backgroundImage: `url(${wholePhoto})` }" />
          </div>
        </transition>
        <span class="ai__grid" />
        <span class="ai__beam" />
        <div class="ai__caption">
          <span class="ai__orb"><i /><i /><i /></span>
          <div v-if="moment.look">
            <b>{{ moment.look.what }}</b>
            <small>{{ moment.look.area.name }} · {{ moment.look.light }} light</small>
          </div>
          <div v-else>
            <b>Putting it all together</b>
            <small>All {{ looks.length }} areas checked</small>
          </div>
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

        <div v-if="looks.length" class="ai__count">
          <b>{{ checked.length }}</b> of {{ looks.length }} skin areas checked
          <div class="ai__bar">
            <i :style="{ width: `${(checked.length / looks.length) * 100}%` }" />
          </div>
        </div>

        <div class="ai__note">
          <span class="ai__time">{{ elapsed }}</span>
          This can take a few minutes. Please keep this page open.
        </div>
      </div>
    </div>

    <div v-if="checked.length" class="ai__found" aria-hidden="true">
      <span class="ai__found-title">Checked so far</span>
      <span v-if="hiddenCount" class="ai__chip is-more">+{{ hiddenCount }} more</span>
      <transition-group name="ai-chip">
        <span v-for="look in shownChecks" :key="look.key" class="ai__chip">
          <q-icon name="check_circle" size="15px" color="positive" />
          {{ look.what }} · {{ look.area.name }}
        </span>
      </transition-group>
    </div>

    <transition name="ai-fade" mode="out-in">
      <div v-if="moment.tip" :key="moment.tip" class="ai__tip">
        <b>Did you know?</b> {{ moment.tip }}
      </div>
    </transition>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildLooks, momentAt } from 'src/utils/aiLooks'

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

// The AI reads all photos together: the looks only show that it works, each one once.
const looks = computed(() => buildLooks(props.photos))
const seconds = ref(0)
const moment = computed(() => momentAt(seconds.value, looks.value))
const checked = computed(() =>
  looks.value
    .slice(0, moment.value.index)
    .map((look, index) => ({ ...look, key: `${index}-${look.what}` })),
)
// The newest few, so that the list stays one or two lines.
const SHOWN_CHECKS = 8
const shownChecks = computed(() => checked.value.slice(-SHOWN_CHECKS))
const hiddenCount = computed(() => Math.max(0, checked.value.length - SHOWN_CHECKS))
const wholePhoto = computed(
  () => (props.photos.find((photo) => /white/i.test(photo.label)) || props.photos[0])?.url || '',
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
  max-width: 900px;
  margin: 0 auto;
  padding: 32px 30px 26px;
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
  gap: 40px;
}
.ai__stage {
  position: relative;
  flex: none;
  width: 300px;
  height: 340px;
  overflow: hidden;
  border-radius: 22px;
  background: #0f172a;
  box-shadow:
    0 0 0 4px #c4b5fd,
    0 14px 30px rgba(76, 29, 149, 0.25);
}
.ai__look {
  position: absolute;
  inset: 0;
  /* Dark like the photo itself, where the photo ends just below the chin. */
  background: #060608;
}
/* The whole photo, placed so that its point (--x, --y) is in the middle of the ring
   and stays there while the photo comes closer. */
.ai__photo {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 240%;
  aspect-ratio: 3 / 4;
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  transform: translate(calc(-1 * var(--x)), calc(-1 * var(--y)));
  transform-origin: var(--x) var(--y);
  animation: ai-zoom 5.4s ease-out;
}
.ai__photo.is-whole {
  inset: 0;
  width: auto;
  aspect-ratio: auto;
  transform: none;
  animation: none;
}
.ai__ring {
  position: absolute;
  top: calc(50% - 60px);
  left: calc(50% - 60px);
  width: 120px;
  height: 120px;
  border: 3px solid #e9d5ff;
  border-radius: 50%;
  box-shadow:
    0 0 0 6px rgba(167, 139, 250, 0.35),
    0 0 30px rgba(167, 139, 250, 0.9);
  animation: ai-ring 2s ease-in-out infinite;
}
.ai__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px);
  background-size: 26px 26px;
  pointer-events: none;
}
.ai__beam {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 2px;
  background: #e9d5ff;
  box-shadow: 0 0 14px 5px rgba(167, 139, 250, 0.55);
  animation: ai-beam 3s ease-in-out infinite alternate;
}
.ai__caption {
  position: absolute;
  right: 12px;
  bottom: 12px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.72);
  backdrop-filter: blur(4px);
  color: #fff;
}
.ai__caption b {
  display: block;
  font-size: 14.5px;
  line-height: 1.25;
}
.ai__caption small {
  color: #c4b5fd;
  font-size: 12px;
}
.ai__orb {
  position: relative;
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #f0abfc, #8b5cf6 55%, #4f46e5);
  animation: ai-turn 4s linear infinite;
}
.ai__orb i {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fff;
}
.ai__orb i:nth-child(1) {
  top: 4px;
  left: 3px;
}
.ai__orb i:nth-child(2) {
  top: 12px;
  right: 2px;
  opacity: 0.7;
}
.ai__orb i:nth-child(3) {
  bottom: 1px;
  left: 12px;
  opacity: 0.5;
}
.ai__text {
  flex: 1 1 340px;
  min-width: 0;
}
.ai__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 20px;
  background: #f3e8ff;
  color: #6d28d9;
  font-size: 13px;
  font-weight: 600;
}
.ai__title {
  margin: 10px 0 4px;
  font-size: 27px;
  font-weight: 700;
  line-height: 1.2;
  background: linear-gradient(90deg, #7c3aed, #db2777, #7c3aed);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: ai-shine 6s linear infinite;
}
.ai__client {
  color: #4b5563;
  font-size: 14.5px;
}
.ai__steps {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 16px 0;
  padding: 0;
  list-style: none;
  font-size: 15px;
}
.ai__steps li {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #312e81;
  font-weight: 600;
}
.ai__steps li.is-done {
  color: #4b5563;
  font-weight: 400;
}
.ai__count {
  margin-bottom: 14px;
  color: #4b5563;
  font-size: 13.5px;
}
.ai__count b {
  color: #6d28d9;
  font-size: 18px;
}
.ai__bar {
  height: 7px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 6px;
  background: #ede9fe;
}
.ai__bar i {
  display: block;
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(90deg, #8b5cf6, #ec4899);
  transition: width 0.6s ease;
}
.ai__note {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #6b7280;
  font-size: 13px;
}
.ai__time {
  color: #6d28d9;
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.ai__found {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px dashed #e5e7eb;
}
.ai__found-title {
  margin-right: 4px;
  color: #6b7280;
  font-size: 12.5px;
}
.ai__chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px 4px 6px;
  border-radius: 14px;
  background: #f0fdf4;
  color: #166534;
  font-size: 12px;
}
.ai__chip.is-more {
  padding-left: 10px;
  background: #f3f4f6;
  color: #4b5563;
}
.ai__tip {
  margin-top: 12px;
  padding: 9px 13px;
  border-left: 4px solid #d946ef;
  border-radius: 10px;
  background: #fdf4ff;
  color: #701a75;
  font-size: 13.5px;
}
.ai-fade-enter-active,
.ai-fade-leave-active {
  transition: opacity 0.5s;
}
.ai-fade-enter-from,
.ai-fade-leave-to {
  opacity: 0;
}
.ai-chip-enter-active {
  transition:
    opacity 0.4s,
    transform 0.4s;
}
.ai-chip-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
@keyframes ai-zoom {
  from {
    transform: translate(calc(-1 * var(--x)), calc(-1 * var(--y))) scale(0.667);
  }
  to {
    transform: translate(calc(-1 * var(--x)), calc(-1 * var(--y))) scale(1);
  }
}
@keyframes ai-ring {
  50% {
    transform: scale(1.08);
  }
}
@keyframes ai-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes ai-beam {
  from {
    transform: translateY(20px);
  }
  to {
    transform: translateY(260px);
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
    width: 240px;
    height: 280px;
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
    text-align: left;
  }
  .ai__note,
  .ai__found {
    justify-content: center;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ai__photo,
  .ai__ring,
  .ai__beam,
  .ai__orb,
  .ai__title {
    animation: none;
  }
  .ai__beam {
    display: none;
  }
  .ai-fade-enter-active,
  .ai-fade-leave-active,
  .ai-chip-enter-active {
    transition: none;
  }
}
</style>
