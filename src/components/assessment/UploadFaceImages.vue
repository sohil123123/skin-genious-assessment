<template>
  <div v-show="!startProcessingStep">
    <div class="row justify-center">
      <div class="upload-container">
        <q-card v-if="assessmentData?.name" flat bordered class="full-width q-mb-md">
          <q-card-section class="bg-grey-1 q-py-sm q-px-md flex items-center justify-between">
            <div class="flex items-center gap-2">
              <q-icon name="person" size="24px" color="primary" />
              <span class="text-subtitle1 text-weight-medium text-dark">
                Client: <strong class="text-black">{{ assessmentData.name }}</strong>
              </span>
            </div>
            <div
              v-if="assessmentData?.age || assessmentData?.gender"
              class="text-caption text-grey-7"
            >
              {{ assessmentData?.gender ? assessmentData.gender + ', ' : ''
              }}{{ assessmentData?.age ? assessmentData.age + ' years' : '' }}
            </div>
          </q-card-section>
        </q-card>

        <h2 v-if="!isPostAssessment" class="upload-title">Upload Face Scan</h2>
        <h2 v-else class="upload-title">Upload After Treatment Face Scan</h2>
        <div class="upload-box" :class="{ 'is-loading': deviceStage }">
          <q-uploader
            ref="uploader"
            url=""
            label="Drag & drop face images here"
            multiple
            accept="image/*"
            flat
            bordered
            no-thumbnails
            class="custom-uploader full-width"
            style="width: 100%; height: 100vh"
          >
            <template v-slot:header></template>

            <template v-slot:list="scope">
              <div
                v-if="scope.files && scope.files.length > 0"
                class="q-pa-md row q-col-gutter-md justify-start items-start"
                style="flex-wrap: wrap"
              >
                <!-- Image card -->
                <div
                  v-for="file in scope.files"
                  :key="file.__key"
                  class="column items-center q-pa-sm"
                  style="width: 150px"
                >
                  <!-- Image thumbnail -->
                  <img
                    v-if="isImage(file)"
                    :src="getPreviewUrl(file)"
                    :alt="file.name"
                    style="
                      width: 140px;
                      height: 140px;
                      object-fit: cover;
                      border-radius: 8px;
                      border: 1px solid #ccc;
                    "
                  />

                  <q-icon
                    v-else
                    name="image"
                    color="grey"
                    size="100px"
                    style="border: 1px solid #ccc; width: 140px; height: 140px; border-radius: 8px"
                  />

                  <!-- Delete button below -->
                  <q-btn
                    size="sm"
                    color="negative"
                    label="Remove"
                    outline
                    rounded
                    class="q-mt-sm"
                    @click="removeFile(file, scope)"
                  />
                </div>
              </div>

              <!-- Empty state -->
              <div class="q-pa-md column items-center justify-center full-width full-height">
                <div class="text-subtitle1 q-mb-sm text-black text-center">
                  Drag & drop face images here
                </div>
                <div class="text-subtitle1 q-mb-md text-black">or</div>
                <q-btn
                  v-if="scope.canAddFiles"
                  label="Choose Files"
                  type="a"
                  no-caps
                  @click="scope.pickFiles"
                  class="btn-custom"
                >
                  <q-uploader-add-trigger />
                </q-btn>
              </div>
            </template>
          </q-uploader>
          <DeviceScanLoader
            v-if="deviceStage"
            :stage="deviceStage"
            :message="deviceStatus"
            :progress="deviceProgress"
            :expected="expectedLights"
            :photos="newPhotos"
          />
        </div>
      </div>
    </div>
  </div>

  <AiProcessing
    v-if="startProcessingStep"
    :clientName="assessmentData?.name || ''"
    :message="processingMessage"
    :photos="processedPhotos"
  />

  <q-banner
    v-if="unfinishedScan && !loading"
    rounded
    class="bg-orange-1 text-orange-10 q-mx-auto q-mt-md"
    style="max-width: 640px"
  >
    {{ unfinishedScan.length }} photo(s) could not be saved:
    {{ unfinishedScan.map((file) => file.name).join(', ') }}. Retry before processing, so that photos
    of two scans are not mixed.
    <template v-slot:action>
      <q-btn flat no-caps label="I will correct it by hand" @click="correctByHand" />
      <q-btn flat no-caps label="Retry" @click="retryScan" />
    </template>
  </q-banner>

  <!-- Only one scan is shown at a time, and the shown one is processed -->
  <div
    v-else-if="hiddenPhotos.length && !loading && !startProcessingStep"
    class="scan-choice q-mx-auto q-mt-md"
  >
    <template v-if="otherScan">
      <div class="text-weight-medium">This client has two scans. Which one do you want to use?</div>
      <q-btn-toggle
        :model-value="otherScan.isNewer ? 'older' : 'new'"
        :options="[
          { label: 'New scan', value: 'new', icon: 'auto_awesome' },
          { label: 'Older scan', value: 'older', icon: 'history' },
        ]"
        class="scan-choice__toggle"
        no-caps
        unelevated
        rounded
        toggle-color="deep-purple-5"
        color="white"
        text-color="deep-purple-5"
        @update:model-value="showOtherScan"
      />
    </template>
    <div class="text-caption text-grey-8">
      Process Scanned Results uses the {{ otherScan?.isNewer ? 'older' : 'new' }} scan shown above, and
      permanently deletes the {{ hiddenPhotos.length }} hidden photo(s).
    </div>
  </div>

  <!-- Nothing is saved before staff have seen the photos and confirmed them -->
  <q-dialog :model-value="!!confirmSource" persistent>
    <q-card class="confirm-card">
      <q-card-section class="q-pb-sm">
        <div class="text-h6">Are these photos of {{ assessmentData?.name || 'this client' }}?</div>
        <div class="text-body2 text-grey-8">
          <template v-if="confirmSource === 'pull'">
            This is the last scan on the scanner. Save it only if it belongs to this client.
          </template>
          <template v-else>
            Check that the whole face is visible, the eyes are closed and no photo is blurred.
          </template>
          <template v-if="storedImages().length">
            The photos that are here now will be hidden, and deleted when you process the scan.
          </template>
        </div>
      </q-card-section>
      <q-card-section class="confirm-photos">
        <figure v-for="photo in newPhotos" :key="photo.name">
          <img :src="photo.url" :alt="photo.label" />
          <figcaption>{{ photo.label }}</figcaption>
        </figure>
      </q-card-section>
      <q-card-actions align="right" class="confirm-actions q-px-md q-pb-md q-gutter-sm">
        <q-btn flat no-caps color="grey-8" label="Cancel" @click="rejectPhotos" />
        <q-btn
          v-if="confirmSource === 'connect'"
          outline
          no-caps
          color="deep-purple-5"
          icon="refresh"
          label="Take again"
          @click="takeAgain"
        />
        <q-btn
          unelevated
          no-caps
          color="deep-purple-5"
          icon="check"
          label="Yes, save these photos"
          @click="acceptPhotos"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <!-- Hidden while the AI works: a new capture would replace the photos it is reading -->
  <div v-if="!startProcessingStep" class="flex justify-center q-mt-lg q-gutter-sm">
    <q-btn
      label="Connect To Device"
      :loading="loading"
      rounded
      no-caps
      size="18px"
      class="btn-custom"
      @click="connectDevice"
    />

    <q-btn
      label="Manually Pull Images"
      :loading="loading"
      rounded
      no-caps
      size="18px"
      class="btn-custom"
      @click="manualPullImages"
    />

    <q-btn
      v-if="uploader?.files.length > 0"
      label="⚡ Process Scanned Results"
      :disable="loading || !!unfinishedScan"
      rounded
      no-caps
      size="18px"
      class="btn-custom"
      @click="startProcessing"
    />
  </div>

  <!-- Only on a Mac, and only to be switched on on the clinic's scanner Mac -->
  <div v-if="!startProcessingStep && offerScannerMac" class="flex justify-center q-mt-sm">
    <q-toggle
      :model-value="scannerMac"
      :disable="checkingScannerMac"
      dense
      size="sm"
      color="deep-purple-5"
      class="text-caption text-grey-8"
      label="This computer is the clinic’s scanner Mac (photos come faster)"
      @update:model-value="switchScannerMac"
    />
  </div>
</template>

<script setup>
import { ref, nextTick, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
// import { useCommonStore } from 'src/stores/commonStore'
import { api } from 'src/boot/axios'
import config from 'src/config.js'
import AiProcessing from 'src/components/assessment/AiProcessing.vue'
import DeviceScanLoader from 'src/components/assessment/DeviceScanLoader.vue'
import { isMac, isScannerMac, scannerProgramAnswers, setScannerMac } from 'src/utils/scannerMac'
import { scanOnThisMac } from 'src/utils/localAgent'
import { Dialog, Notify, LocalStorage } from 'quasar'
import {
  deviceErrorMessage,
  fetchScanFiles,
  fileStem,
  forEachPhoto,
  newerScanTime,
  separateScans,
  scanTargetChanged,
  switchScan,
} from 'src/utils/deviceScan.js'

const loading = ref(false)
const route = useRoute()
const sessionId = computed(() => route.query.session_id ? Number(route.query.session_id) : null)
const currentSession = computed(() => {
  if (!sessionId.value || !assessmentData.value.treatment_sessions?.treatments) return null
  return assessmentData.value.treatment_sessions.treatments.find(t => t.id === sessionId.value)
})
const postImages = computed(() => {
  if (sessionId.value && currentSession.value) {
    return currentSession.value.post_images || []
  }
  return assessmentData.value.post_images || []
})

// const commonStore = useCommonStore()
const emit = defineEmits(['process', 'save_data', 'update:startProcessingStep'])

const props = defineProps({
  assessmentData: {
    type: Object,
    default: () => ({}),
  },
  uploadImagesStep: {
    type: Boolean,
    default: false,
  },
  isPostAssessment: {
    type: Boolean,
    default: false,
  },
  startProcessingStep: {
    type: Boolean,
    default: false,
  },
  processingMessage: {
    type: String,
    default: 'Processing scanned images...',
  },
  // Stores one photo in the assessment or treatment session of this screen.
  saveImage: {
    type: Function,
    default: null,
  },
})

const assessmentData = ref(props.assessmentData)

// Keep assessmentData ref in sync with prop changes
watch(
  () => props.assessmentData,
  (newVal) => {
    assessmentData.value = newVal
  },
  { deep: true },
)

const startProcessingStep = ref(props.startProcessingStep)

// Keep it in sync with parent changes
watch(
  () => props.startProcessingStep,
  (val) => {
    startProcessingStep.value = val
  },
)

// Emit changes back to parent whenever child updates it
watch(startProcessingStep, (val) => {
  emit('update:startProcessingStep', val)
})

const uploader = ref(null)

onMounted(() => {
  if (assessmentData.value.images && !props.isPostAssessment) {
    // Convert remote images to file-like objects
    const preloadFiles = assessmentData.value.images.map((img) => ({
      __key: img.id, // unique key for v-for
      name: img.name,
      url: img.url,
      __uploaded: true, // custom flag to mark already uploaded files
      size: 0,
      type: 'image/png',
    }))

    // Access uploader instance and inject these files
    if (uploader.value) addUniqueFiles(preloadFiles)
  }

  if (props.isPostAssessment && postImages.value.length > 0) {
    // Convert remote images to file-like objects
    const preloadFiles = postImages.value.map((img) => ({
      __key: img.id, // unique key for v-for
      name: img.name,
      url: img.url,
      __uploaded: true, // custom flag to mark already uploaded files
      size: 0,
      type: 'image/png',
    }))

    // Access uploader instance and inject these files
    if (uploader.value) addUniqueFiles(preloadFiles)
  }
})

watch(
  () => assessmentData.value.images,
  () => {
    if (assessmentData.value.images && !props.isPostAssessment) {
      // Convert remote images to file-like objects
      const preloadFiles = assessmentData.value.images.map((img) => ({
        __key: img.id, // unique key for v-for
        name: img.name,
        url: img.url,
        __uploaded: true, // custom flag to mark already uploaded files
        size: 0,
        type: 'image/jpeg',
      }))

      // Access uploader instance and inject these files
      if (uploader.value) addUniqueFiles(preloadFiles)
    }
  },
)

watch(
  () => postImages.value,
  (val) => {
    if (props.isPostAssessment && val && val.length > 0) {
      // Convert remote images to file-like objects
      const preloadFiles = val.map((img) => ({
        __key: img.id, // unique key for v-for
        name: img.name,
        url: img.url,
        __uploaded: true, // custom flag to mark already uploaded files
        size: 0,
        type: 'image/jpeg',
      }))

      // Access uploader instance and inject these files
      if (uploader.value) addUniqueFiles(preloadFiles)
    }
  },
  { deep: true }
)

// --- Scanner capture -------------------------------------------------------

const deviceStage = ref('') // capture, fetch, save or remove while the loader is shown
const deviceStatus = ref('')
const deviceProgress = ref(0)
const unfinishedScan = ref(null) // files of the new scan that could not be stored
// Photos of the new scan: shown while they arrive, for confirmation and while saving.
const newPhotos = ref([])
const confirmSource = ref('') // connect or pull while staff are asked to confirm
let closed = false

// Leaving halfway would leave photos of the old and the new scan together.
let saving = false
const stayWhileSaving = () => {
  if (!saving) return true
  notifyDevice('warning', 'Please wait until all photos are saved.')
  return false
}
onBeforeRouteLeave(stayWhileSaving)
onBeforeRouteUpdate(stayWhileSaving)
const warnOnClose = (event) => {
  if (saving) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', warnOnClose))

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnOnClose)
  closed = true
  clearNewPhotos()
})

const storedImages = () =>
  (props.isPostAssessment ? postImages.value : assessmentData.value.images) || []
const storedIds = () => storedImages().map((image) => image.id)

const lightLabel = (light) => config.IMAGE_MODE_LABELS[light] || light.replaceAll('_', ' ')

/** Lights of the clinic's scanner: one scan has exactly one photo of each. */
const scannerLights = () => {
  const client = JSON.parse(LocalStorage.getItem('user') || 'null')
  const machine = String(
    assessmentData.value.face_scan_machine || client?.face_scan_machine || '6',
  ).charAt(0)
  return config.IMAGES_ORDER[machine] || config.IMAGES_ORDER['6']
}
const expectedLights = ref([])

function addNewPhoto(file) {
  const name = fileStem(file.name)
  newPhotos.value.push({
    name,
    label: lightLabel(name),
    file,
    url: URL.createObjectURL(file),
    saved: false,
  })
}

function clearNewPhotos() {
  confirmSource.value = ''
  newPhotos.value.forEach((photo) => URL.revokeObjectURL(photo.url))
  newPhotos.value = []
}

const notifyDevice = (type, message) => Notify.create({ type, message, timeout: 6000 })

// Photos of older scans. A new scan hides them; they are deleted only when the new
// scan is processed. The browser remembers them, so a reload does not mix two scans.
const hiddenIds = ref([])
const previousIds = ref([]) // the hidden scan that staff can switch to
const hiddenKey = computed(() =>
  assessmentData.value?.id
    ? ['hidden-scan', assessmentData.value.id, props.isPostAssessment ? 'post' : 'pre']
        .concat((props.isPostAssessment && sessionId.value) || [])
        .join('-')
    : null,
)
const hiddenPhotos = computed(() => storedImages().filter((image) => hiddenIds.value.includes(image.id)))

/** The scan staff can switch to, and whether it is newer than the one shown. */
const otherScan = computed(() => {
  const other = hiddenPhotos.value.filter((image) => previousIds.value.includes(image.id))
  const shown = storedImages().filter((image) => !hiddenIds.value.includes(image.id))
  if (!other.length || !shown.length) return null
  const newest = (images) => Math.max(...images.map((image) => image.id))
  return { isNewer: newest(other) > newest(shown) }
})

function keepHidden({ hidden = [], previous = [] } = {}) {
  hiddenIds.value = hidden
  previousIds.value = previous
  if (!hiddenKey.value) return
  if (hidden.length) LocalStorage.set(hiddenKey.value, { hidden, previous })
  else LocalStorage.remove(hiddenKey.value)
}

const showOtherScan = () =>
  keepHidden(switchScan({ hidden: hiddenIds.value, previous: previousIds.value }, storedIds()))

const loadHidden = () => {
  const kept = (hiddenKey.value && LocalStorage.getItem(hiddenKey.value)) || {}
  // Until December 2026 only the list of hidden ids was kept.
  const { hidden = [], previous = [] } = Array.isArray(kept) ? { hidden: kept, previous: kept } : kept
  hiddenIds.value = hidden
  previousIds.value = previous
}
watch(hiddenKey, loadHidden, { immediate: true })

// Two scans shown together, for example from another computer: show the newest only.
watch(
  () => [hiddenKey.value, storedIds().join()].join('|'),
  () => {
    const busy = loading.value || unfinishedScan.value || startProcessingStep.value
    if (!hiddenKey.value || busy) return
    if (hiddenPhotos.value.length) {
      // All photos of the shown scan were removed by hand: show the other scan again.
      const ids = storedIds()
      if (ids.some((id) => !hiddenIds.value.includes(id))) return
      const back = previousIds.value.some((id) => ids.includes(id)) ? previousIds.value : ids
      keepHidden({ hidden: ids.filter((id) => !back.includes(id)) })
      return
    }
    const separated = separateScans(storedImages(), scannerLights())
    if (separated) keepHidden(separated)
  },
  { immediate: true },
)
watch(hiddenIds, () => {
  if (!uploader.value) return
  const unsaved = uploader.value.files.filter((file) => !file.__uploaded)
  addUniqueFiles([
    ...storedImages().map((image) => ({
      __key: image.id,
      name: image.name,
      url: image.url,
      __uploaded: true,
      size: 0,
      type: 'image/jpeg',
    })),
    ...unsaved,
  ])
})

function correctByHand() {
  unfinishedScan.value = null
  loadHidden()
}

/** Runs one scanner request, and returns what is needed to fetch its photos. */
async function requestScan(path) {
  const user = JSON.parse(LocalStorage.getItem('user') || 'null')
  // The clinic's Mac keeps the photos in a folder named after the client and the stage.
  const params = {
    assessment_id: assessmentData.value?.id,
    stage: props.isPostAssessment ? 'after' : 'before',
  }
  // On the scanner Mac itself, its scanner program is asked straight away: much faster.
  let data = scannerMac.value ? await scanOnThisMac(api, path, user?.clinic_id, params) : null
  if (!data) ({ data } = await api.get(`/device/${path}/${user?.clinic_id}`, { params }))
  if (!data.results?.scan_token) {
    // The clinic's Mac or this login cannot send photos: they are only in the Mac's folder.
    notifyDevice('positive', data.message)
    return null
  }
  expectedLights.value = data.results.images.map(fileStem).map((name) => ({
    name,
    label: lightLabel(name),
  }))
  return data.results
}

// On the clinic's scanner Mac the photos come from the scanner program on it.
const offerScannerMac = isMac()
const scannerMac = ref(isScannerMac())
const checkingScannerMac = ref(false)

async function switchScannerMac(on) {
  if (!on) {
    setScannerMac(false)
    scannerMac.value = false
    return
  }
  checkingScannerMac.value = true
  try {
    if (await scannerProgramAnswers()) {
      setScannerMac(true)
      scannerMac.value = true
      notifyDevice('positive', 'Photos will now come straight from this Mac.')
    } else {
      notifyDevice(
        'warning',
        'The scanner program on this computer does not answer. If Chrome asked, allow this site to reach apps on this device, then try again.',
      )
    }
  } finally {
    checkingScannerMac.value = false
  }
}

/** Gets the photos and asks staff to confirm them. */
async function showForConfirmation(scan, source) {
  deviceStage.value = 'fetch'
  await fetchScanFiles(api, scan, {
    local: scannerMac.value,
    onProgress: (number, total) => {
      deviceStatus.value = `Getting photo ${number} of ${total}…`
      deviceProgress.value = number / total
    },
    onPhoto: (file) => {
      if (!closed) addNewPhoto(file)
    },
  })
  if (!closed) confirmSource.value = source
}

async function withDevice(action) {
  if (!props.saveImage || !assessmentData.value?.id) {
    notifyDevice(
      'warning',
      props.isPostAssessment
        ? 'Select the treatment session first.'
        : 'The assessment is not saved yet. Go back and open this step again.',
    )
    return
  }
  loading.value = true
  deviceProgress.value = 0
  try {
    await action()
  } catch (error) {
    console.error(error)
    clearNewPhotos()
    notifyDevice('negative', await deviceErrorMessage(error))
  } finally {
    deviceStage.value = ''
    deviceStatus.value = ''
    loading.value = false
  }
}

/** Throws when the screen has moved on to another client or another session. */
function guardTarget() {
  const target = hiddenKey.value
  return () => {
    if (closed || target !== hiddenKey.value) throw scanTargetChanged()
  }
}

async function whileSaving(action) {
  saving = true
  try {
    return await action()
  } finally {
    saving = false
  }
}

/** Stores the photos. `older` are the photos they take the place of, as for keepHidden. */
async function saveScan(files, older) {
  const stillHere = guardTarget()
  stillHere()
  unfinishedScan.value = null
  hiddenIds.value = older.hidden
  previousIds.value = older.previous
  confirmSource.value = ''
  deviceStage.value = 'save'
  if (!newPhotos.value.length) files.forEach(addNewPhoto)
  expectedLights.value = newPhotos.value.map(({ name, label }) => ({ name, label }))

  const failed = await whileSaving(() =>
    forEachPhoto(
      files,
      async (file) => {
        stillHere()
        await props.saveImage(file)
        const photo = newPhotos.value.find((item) => item.name === fileStem(file.name))
        if (photo) photo.saved = true
      },
      (number, total) => {
        deviceStatus.value = `Saving photo ${number} of ${total}…`
        deviceProgress.value = number / total
      },
    ),
  )
  clearNewPhotos()
  if (failed.length) {
    unfinishedScan.value = failed
    return
  }
  // Remembered only now: an incomplete scan must not take the place of a complete one.
  keepHidden(older)
  notifyDevice('positive', 'All photos are saved.')
}

/** Deletes the hidden photos for good. False when some are still there. */
async function deleteHiddenPhotos() {
  const stillHere = guardTarget()
  loading.value = true
  deviceStage.value = 'remove'
  try {
    const failed = await whileSaving(() =>
      forEachPhoto(
        hiddenPhotos.value,
        (image) => {
          stillHere()
          return deleteStoredImage(image.id)
        },
        (number, total) => {
          deviceStatus.value = `Removing old photo ${number} of ${total}…`
          deviceProgress.value = number / total
        },
      ),
    )
    if (failed.length) {
      notifyDevice(
        'negative',
        `${failed.length} older photo(s) could not be removed. Press Process Scanned Results again.`,
      )
      return false
    }
    keepHidden()
    return true
  } finally {
    deviceStage.value = ''
    deviceStatus.value = ''
    loading.value = false
  }
}

async function connectDevice() {
  await withDevice(async () => {
    clearNewPhotos()
    expectedLights.value = scannerLights().map((name) => ({ name, label: lightLabel(name) }))
    deviceStage.value = 'capture'
    deviceStatus.value = 'This takes about a minute…'
    const scan = await requestScan('connect')
    if (scan) await showForConfirmation(scan, 'connect')
  })
}

async function manualPullImages() {
  await withDevice(async () => {
    clearNewPhotos()
    expectedLights.value = scannerLights().map((name) => ({ name, label: lightLabel(name) }))
    deviceStage.value = 'fetch'
    deviceStatus.value = 'Looking for the last scan…'
    const scan = await requestScan('pull-last-images')
    if (scan) await showForConfirmation(scan, 'pull')
  })
}

const acceptPhotos = () =>
  withDevice(() =>
    saveScan(
      newPhotos.value.map((photo) => photo.file),
      {
        hidden: storedIds(),
        previous: storedIds().filter((id) => !hiddenIds.value.includes(id)),
      },
    ),
  )

function rejectPhotos() {
  clearNewPhotos()
  notifyDevice('info', 'These photos were not saved.')
}

function takeAgain() {
  clearNewPhotos()
  connectDevice()
}

const retryScan = () =>
  withDevice(() =>
    saveScan(unfinishedScan.value, { hidden: hiddenIds.value, previous: previousIds.value }),
  )

function addUniqueFiles(newFiles) {
  // Clear existing files to prevent duplication and sync with props
  const visible = newFiles.filter((file) => !hiddenIds.value.includes(file.__key))
  uploader.value.files.splice(0, uploader.value.files.length, ...visible)
}

// Utility functions
const isImage = (file) => file.type?.startsWith('image/') || file.__uploaded
const getPreviewUrl = (file) => (file.__uploaded ? file.url : URL.createObjectURL(file))

// async function fileToBase64(fileWrapper) {
//   return new Promise((resolve, reject) => {
//     const reader = new FileReader()

//     // Quasar stores the real File in fileWrapper.__file
//     const actualFile = fileWrapper.__file || fileWrapper

//     if (!(actualFile instanceof Blob)) {
//       return reject(new Error('Invalid file type passed to fileToBase64()'))
//     }

//     reader.onload = () => {
//       const base64 = reader.result.split(',')[1]
//       resolve(base64)
//     }

//     reader.onerror = (error) => reject(error)
//     reader.readAsDataURL(actualFile)
//   })
// }

// async function prepareUploaderImages() {
//   if (!uploader.value || !uploader.value.files.length) return []

//   const base64List = await Promise.all(uploader.value.files.map((f) => fileToBase64(f)))

//   return base64List
// }

const processedPhotos = ref([]) // the photos on the screen while the AI works
function clearProcessedPhotos() {
  processedPhotos.value.forEach(({ url }) => url.startsWith('blob:') && URL.revokeObjectURL(url))
  processedPhotos.value = []
}
watch(startProcessingStep, (busy) => {
  if (!busy) clearProcessedPhotos()
})
onBeforeUnmount(clearProcessedPhotos)

async function startProcessing() {
  if (loading.value || startProcessingStep.value) return

  // One scan only, one photo per light: never send the AI photos of two scans.
  const lights = scannerLights().length
  const shown = uploader.value?.files.length || 0
  if (shown > lights) {
    notifyDevice(
      'warning',
      `There are ${shown} photos, but one scan has ${lights}. Remove the extra photos and try again.`,
    )
    return
  }

  if (!(await processOlderPhotos())) return
  if (hiddenPhotos.value.length && !(await deleteHiddenPhotos())) return

  processedPhotos.value = (uploader.value?.files || []).map((file) => ({
    label: lightLabel(fileStem(file.__uploaded ? file.url : file.name)),
    url: getPreviewUrl(file),
  }))
  startProcessingStep.value = true
  await nextTick()
  // const base64Images = await prepareUploaderImages(uploader)
  if (uploader.value && uploader.value.files) {
    // INFO: This is used for Base64 images
    // emit('process', base64Images)

    // ✅ Separate files based on upload status
    const newFiles = uploader.value.files.filter((file) => !file.__uploaded) // only new ones
    // const existingFiles = uploader.value.files.filter(file => file.__uploaded) // preloaded ones

    // 🔹 Option 1: Only emit new binary files (for upload)
    emit('process', newFiles)
  } else {
    startProcessingStep.value = false
    console.warn('Uploader not ready or has no files')
  }
}

/**
 * Asks before processing photos when the scanner has a newer scan of this client:
 * staff decide, because it may also be a scan they did not want.
 */
async function processOlderPhotos() {
  // New photos that are not stored yet go with Process: they are the newest.
  if (!assessmentData.value?.id || uploader.value?.files.some((file) => !file.__uploaded)) return true
  const scannedAt = await newerScanTime(api, assessmentData.value.id, {
    stage: props.isPostAssessment ? 'after' : 'before',
    sessionId: props.isPostAssessment ? sessionId.value : null,
  })
  if (!scannedAt) return true
  const time = new Date(scannedAt * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return new Promise((resolve) => {
    Dialog.create({
      title: 'A newer scan is on the scanner',
      message:
        `The scanner took a newer scan of this client at ${time}, but these photos are from an older scan. ` +
        'Get the new photos first with Manually Pull Images, or process these photos anyway.',
      persistent: true,
      ok: { label: 'Process these photos', color: 'primary', flat: true },
      cancel: { label: 'Get the new photos', color: 'primary', unelevated: true },
    })
      .onOk(() => resolve(true))
      .onCancel(() => resolve(false))
  })
}

/** Deletes a stored image on the server and from the assessment on screen. */
async function deleteStoredImage(imageId) {
  if (props.isPostAssessment && sessionId.value) {
    await api.delete(`/treatment-sessions/${sessionId.value}/images/${imageId}`)
    if (assessmentData.value?.treatment_sessions?.treatments) {
      const treatment = assessmentData.value.treatment_sessions.treatments.find(
        (t) => t.id === sessionId.value
      )
      if (treatment && treatment.post_images) {
        treatment.post_images = treatment.post_images.filter((img) => img.id !== imageId)
      }
    }
  } else {
    const type = props.isPostAssessment ? 'post' : 'pre'
    await api.delete(`/assessments/${assessmentData.value.id}/images/${imageId}/${type}`)
    if (props.isPostAssessment) {
      if (assessmentData.value.post_images) {
        assessmentData.value.post_images = assessmentData.value.post_images.filter(
          (img) => img.id !== imageId
        )
      }
    } else {
      if (assessmentData.value.images) {
        assessmentData.value.images = assessmentData.value.images.filter(
          (img) => img.id !== imageId
        )
      }
    }
  }
}

async function removeFile(file, scope) {
  try {
    // ✅ 1️⃣ If it’s an already uploaded image
    if (file.__uploaded && file.__key) {
      // ✅ 2️⃣ Call backend API to delete the image
      await deleteStoredImage(file.__key)

      // ✅ 3️⃣ Remove visually from uploader
      scope.removeFile(file)

      console.log(`Deleted image ID ${file.__key} from server`)
    } else {
      // ✅ 4️⃣ If it's a newly added file (not uploaded yet)
      scope.removeFile(file)
      console.log(`Removed unsaved image: ${file.name}`)
    }
  } catch (err) {
    console.error('Error deleting image:', err)
  }
}
</script>

<style scoped>
.upload-box {
  position: relative;
  width: 100%;
}
.upload-box.is-loading {
  min-height: 330px;
}
.upload-box.is-loading .custom-uploader {
  visibility: hidden;
}
.scan-choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  max-width: 560px;
  padding: 14px 18px;
  border-radius: 14px;
  background: #f5f3ff;
  text-align: center;
}
.scan-choice__toggle {
  border: 1px solid #7e57c2;
}
.confirm-card {
  width: 880px;
  max-width: 95vw;
}
.confirm-actions {
  position: sticky;
  bottom: 0;
  background: #fff;
}
.confirm-photos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 12px;
}
.confirm-photos figure {
  margin: 0;
}
.confirm-photos img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: 10px;
  background: #111827;
}
.confirm-photos figcaption {
  margin-top: 6px;
  font-size: 12px;
  text-align: center;
  color: #5b5f77;
}
</style>
