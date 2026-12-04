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
      </div>
    </div>
  </div>

  <div v-if="startProcessingStep">
    <div class="container" id="scan-animation">
      <q-card
        v-if="assessmentData?.name"
        flat
        bordered
        class="q-mx-auto q-mb-lg"
        style="max-width: 500px"
      >
        <q-card-section class="bg-grey-1 q-py-sm q-px-md flex items-center justify-between">
          <div class="flex items-center gap-2">
            <q-icon name="person" size="20px" color="primary" />
            <span class="text-subtitle2 text-weight-medium text-dark text-left">
              Processing scan for: <strong class="text-black">{{ assessmentData.name }}</strong>
            </span>
          </div>
        </q-card-section>
      </q-card>
      <h6 class="heading">{{ processingMessage }}</h6>
      <div class="scanner"></div>
    </div>
  </div>

  <!-- Photos of the scanner capture being saved -->
  <div v-if="deviceStatus" class="q-mx-auto q-mt-md text-center" style="max-width: 420px">
    <div class="text-body2 text-grey-8 q-mb-sm">{{ deviceStatus }}</div>
    <q-linear-progress :value="deviceProgress" :indeterminate="!deviceProgress" rounded size="8px" />
  </div>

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

  <q-banner
    v-else-if="hiddenPhotos.length && !loading && !startProcessingStep"
    rounded
    class="bg-grey-2 text-grey-9 q-mx-auto q-mt-md"
    style="max-width: 640px"
  >
    {{ hiddenPhotos.length }} older photo(s) are hidden. They will be deleted permanently when you
    process the new scan.
    <template v-slot:action>
      <q-btn flat no-caps label="Show them again" @click="keepHidden([])" />
    </template>
  </q-banner>

  <!-- Last scan on the scanner: it may be another client's, so staff confirm it first -->
  <q-dialog :model-value="pulledPhotos.length > 0" persistent>
    <q-card style="width: 720px; max-width: 95vw">
      <q-card-section>
        <div class="text-h6">Are these photos of {{ assessmentData?.name || 'this client' }}?</div>
        <div class="text-body2 text-grey-7">
          This is the last scan on the scanner. Save it only if it belongs to this client.
          <template v-if="storedImages().length">
            The photos that are here now will be hidden, and deleted when you process the scan.
          </template>
        </div>
      </q-card-section>
      <q-card-section class="row q-col-gutter-sm">
        <div v-for="photo in pulledPhotos" :key="photo.file.name" class="col-4 col-sm">
          <img :src="photo.url" :alt="photo.file.name" style="width: 100%; border-radius: 8px" />
          <div class="text-caption text-center ellipsis">{{ photo.file.name }}</div>
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps color="grey-8" label="No, cancel" @click="closePulledPhotos" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          label="Yes, save to this client"
          @click="savePulledPhotos"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <!-- Start Face Scan Button -->
  <div class="flex justify-center q-mt-lg q-gutter-sm">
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
      v-if="uploader?.files.length > 0 && !startProcessingStep"
      label="⚡ Process Scanned Results"
      :disable="loading || !!unfinishedScan"
      rounded
      no-caps
      size="18px"
      class="btn-custom"
      @click="startProcessing"
    />
  </div>
</template>

<script setup>
import { ref, nextTick, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
// import { useCommonStore } from 'src/stores/commonStore'
import { api } from 'src/boot/axios'
import config from 'src/config.js'
import { Notify, LocalStorage } from 'quasar'
import {
  deviceErrorMessage,
  fetchScanFiles,
  forEachPhoto,
  scanTargetChanged,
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

const deviceStatus = ref('')
const deviceProgress = ref(0)
const unfinishedScan = ref(null) // files of the new scan that could not be stored
const pulledPhotos = ref([])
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
  closePulledPhotos()
})

const storedImages = () =>
  (props.isPostAssessment ? postImages.value : assessmentData.value.images) || []

const notifyDevice = (type, message) => Notify.create({ type, message, timeout: 6000 })

// Photos of older scans. A new scan hides them; they are deleted only when the new
// scan is processed. The browser remembers them, so a reload does not mix two scans.
const hiddenIds = ref([])
const hiddenKey = computed(() =>
  assessmentData.value?.id
    ? ['hidden-scan', assessmentData.value.id, props.isPostAssessment ? 'post' : 'pre']
        .concat((props.isPostAssessment && sessionId.value) || [])
        .join('-')
    : null,
)
const hiddenPhotos = computed(() => storedImages().filter((image) => hiddenIds.value.includes(image.id)))

function keepHidden(ids) {
  hiddenIds.value = ids
  if (!hiddenKey.value) return
  if (ids.length) LocalStorage.set(hiddenKey.value, ids)
  else LocalStorage.remove(hiddenKey.value)
}

const loadHidden = () => {
  hiddenIds.value = (hiddenKey.value && LocalStorage.getItem(hiddenKey.value)) || []
}
watch(hiddenKey, loadHidden, { immediate: true })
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
  const { data } = await api.get(`/device/${path}/${user?.clinic_id}`)
  if (!data.results?.scan_token) {
    // The clinic's Mac or this login cannot send photos: they are only in the Mac's folder.
    notifyDevice('positive', data.message)
    return null
  }
  return data.results
}

const fetchPhotos = (scan) =>
  fetchScanFiles(api, scan, (number, total) => {
    deviceStatus.value = `Getting photo ${number} of ${total} from the scanner…`
    deviceProgress.value = number / total / 2
  })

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
    notifyDevice('negative', await deviceErrorMessage(error))
  } finally {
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

/** Stores the photos. `older` are the ids of the photos they take the place of. */
async function saveScan(files, older) {
  const stillHere = guardTarget()
  stillHere()
  unfinishedScan.value = null
  hiddenIds.value = older

  const failed = await whileSaving(() =>
    forEachPhoto(
      files,
      (file) => {
        stillHere()
        return props.saveImage(file)
      },
      (number, total) => {
        deviceStatus.value = `Saving photo ${number} of ${total}…`
        deviceProgress.value = 0.5 + number / total / 2
      },
    ),
  )
  if (failed.length) {
    unfinishedScan.value = failed
    return
  }
  // Remembered only now: an incomplete scan must not take the place of a complete one.
  keepHidden(older)
  notifyDevice('positive', 'All photos are saved. Please check them.')
}

const storedIds = () => storedImages().map((image) => image.id)

/** Deletes the hidden photos for good. False when some are still there. */
async function deleteHiddenPhotos() {
  const stillHere = guardTarget()
  loading.value = true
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
    keepHidden([])
    return true
  } finally {
    deviceStatus.value = ''
    loading.value = false
  }
}

async function connectDevice() {
  await withDevice(async () => {
    deviceStatus.value = 'Taking photos. This takes about a minute…'
    const scan = await requestScan('connect')
    if (!scan) return
    const files = await fetchPhotos(scan)
    await saveScan(files, storedIds())
  })
}

async function manualPullImages() {
  await withDevice(async () => {
    deviceStatus.value = 'Looking for the last scan…'
    const scan = await requestScan('pull-last-images')
    if (!scan) return
    const files = await fetchPhotos(scan)
    if (closed) return
    pulledPhotos.value = files.map((file) => ({ file, url: URL.createObjectURL(file) }))
  })
}

function closePulledPhotos() {
  pulledPhotos.value.forEach((photo) => URL.revokeObjectURL(photo.url))
  pulledPhotos.value = []
}

async function savePulledPhotos() {
  const files = pulledPhotos.value.map((photo) => photo.file)
  closePulledPhotos()
  await withDevice(() => saveScan(files, storedIds()))
}

const retryScan = () => withDevice(() => saveScan(unfinishedScan.value, hiddenIds.value))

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

async function startProcessing() {
  // One scan only, one photo per light: never send the AI photos of two scans.
  const client = JSON.parse(LocalStorage.getItem('user') || 'null')
  const machine = String(
    assessmentData.value.face_scan_machine || client?.face_scan_machine || '6',
  ).charAt(0)
  const lights = (config.IMAGES_ORDER[machine] || config.IMAGES_ORDER['6']).length
  const shown = uploader.value?.files.length || 0
  if (shown > lights) {
    notifyDevice(
      'warning',
      `There are ${shown} photos, but one scan has ${lights}. Remove the extra photos and try again.`,
    )
    return
  }

  if (hiddenPhotos.value.length && !(await deleteHiddenPhotos())) return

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
    console.warn('Uploader not ready or has no files')
  }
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
