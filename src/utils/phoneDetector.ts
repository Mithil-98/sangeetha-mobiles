// On-device phone detection for camera scanning.
//
// Uses Google's MediaPipe Object Detector with the EfficientDet-Lite0 model
// (trained on COCO, which has a "cell phone" class). The engine
// (WebAssembly) and the model are served by this site and run inside the
// browser: camera frames never leave the device.
//
// It can tell that something is a phone and where it is in the picture. It
// can't tell which model it is: that's left to colour matching, and the page
// says so.

import type { ObjectDetector } from '@mediapipe/tasks-vision'

/** Whether this browser can open a camera here (needs https or localhost). */
export function canUseCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

export const MODEL_PATH = '/models/efficientdet_lite0.tflite'

export interface PhoneBox {
  /** In video pixels */
  x: number
  y: number
  width: number
  height: number
  /** 0-1: how sure the model is that this is a phone */
  score: number
}

let loading: Promise<ObjectDetector> | null = null

/** Loads the detector once (about 20 MB the first time, then cached). */
export function loadPhoneDetector(): Promise<ObjectDetector> {
  loading ??= (async () => {
    // Loaded only when the camera opens, so other pages stay light.
    const [{ ObjectDetector }, loader, binary] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('@mediapipe/tasks-vision/vision_wasm_internal.js?url'),
      import('@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'),
    ])
    return ObjectDetector.createFromOptions(
      { wasmLoaderPath: loader.default, wasmBinaryPath: binary.default },
      {
        baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
        runningMode: 'VIDEO',
        categoryAllowlist: ['cell phone'],
        scoreThreshold: 0.3,
        maxResults: 3,
      },
    )
  })().catch((error) => {
    loading = null // allow another try
    throw error
  })
  return loading
}

/** The most likely phone in a video frame, if any. */
export function detectPhone(detector: ObjectDetector, video: HTMLVideoElement, now: number): PhoneBox | null {
  const result = detector.detectForVideo(video, now)
  let best: PhoneBox | null = null
  for (const detection of result.detections) {
    const box = detection.boundingBox
    const score = detection.categories[0]?.score ?? 0
    if (box && (!best || score > best.score)) {
      best = { x: box.originX, y: box.originY, width: box.width, height: box.height, score }
    }
  }
  return best
}
