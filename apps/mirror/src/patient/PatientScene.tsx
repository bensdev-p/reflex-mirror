import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { animatePatient, buildPatient, buildRoom, buildStool, type Mood, type Pose } from './rig'

export type { Mood, Pose }

/** 30 frames a second keeps small computers such as a Raspberry Pi cool. */
const FRAME_MS = 1000 / 30

/**
 * A simple stand-in patient made from basic shapes. It proves the screen and the restricted
 * shoulder, and the TalkingHead patient replaces it later behind the same props.
 */
export default function PatientScene(props: { pose: Pose; mood: Mood; speaking: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const [failure, setFailure] = useState<Error | null>(null)

  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const element = host.current!
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch (error) {
      setFailure(error as Error)
      return
    }
    renderer.setPixelRatio(1)
    renderer.setSize(element.clientWidth, element.clientHeight)
    element.append(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xc9b9a6)
    const key = new THREE.DirectionalLight(0xfff1de, 2.6)
    key.position.set(-2, 3.5, 4)
    const patient = buildPatient()
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6c, 1.9), key, buildRoom(), buildStool(), patient.root)

    const camera = new THREE.PerspectiveCamera(30, element.clientWidth / element.clientHeight, 0.1, 20)
    const target = new THREE.Vector3()
    // A long first step puts the patient straight into the starting pose.
    animatePatient(patient, camera, target, latest.current, 0, 10)
    renderer.render(scene, camera)

    let last = performance.now()
    renderer.setAnimationLoop((now) => {
      if (now - last < FRAME_MS - 2) return
      const delta = Math.min((now - last) / 1000, 0.1)
      last = now
      animatePatient(patient, camera, target, latest.current, now / 1000, delta)
      renderer.render(scene, camera)
    })

    return () => {
      renderer.setAnimationLoop(null)
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  if (failure) throw failure
  return <div ref={host} className="size-full overflow-hidden" role="img" aria-label="The patient in the exam room" />
}
