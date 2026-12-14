"use client"

import { Suspense, useMemo } from "react"
import { Canvas } from "@react-three/fiber"
import {
  ContactShadows,
  Environment,
  OrbitControls,
  useFBX,
} from "@react-three/drei"
import {
  ACESFilmicToneMapping,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  type Material,
} from "three"

function createRenderMaterial(material: Material) {
  if (!(material instanceof MeshPhongMaterial || material instanceof MeshLambertMaterial)) {
    return material.clone()
  }

  const name = material.name.toLowerCase()
  const source = material
  const settings = {
    color: source.color.clone(),
    metalness: 0.04,
    roughness: 0.42,
    clearcoat: 0.18,
    clearcoatRoughness: 0.3,
    transmission: 0,
    thickness: 0,
    ior: 1.5,
    transparent: source.transparent,
    opacity: source.opacity,
    depthWrite: source.depthWrite,
    side: source.side,
    map: source.map,
    alphaMap: source.alphaMap,
  }

  if (name.includes("black")) {
    settings.color.set("#151416")
    settings.metalness = 0.22
    settings.roughness = 0.24
    settings.clearcoat = 0.85
    settings.clearcoatRoughness = 0.16
  } else if (name.includes("blinn")) {
    settings.metalness = 0.08
    settings.roughness = 0.14
    settings.clearcoat = 0.9
    settings.clearcoatRoughness = 0.12
  } else if (name.includes("iron")) {
    settings.color.set("#d8d1d0")
    settings.metalness = 0.92
    settings.roughness = 0.14
    settings.clearcoat = 0.55
    settings.clearcoatRoughness = 0.12
  } else if (name.includes("crystal")) {
    settings.color.set("#fffaf9")
    settings.metalness = 0
    settings.roughness = 0.035
    settings.clearcoat = 1
    settings.clearcoatRoughness = 0.04
    settings.transmission = 1
    settings.thickness = 0.5
    settings.ior = 1.45
    settings.transparent = true
    settings.opacity = Math.min(source.opacity, 0.42)
    settings.depthWrite = false
  } else if (name.includes("blush")) {
    settings.roughness = 0.58
    settings.clearcoat = 0.12
  } else if (name.includes("wood")) {
    settings.roughness = 0.48
    settings.clearcoat = 0.08
  }

  return new MeshPhysicalMaterial({
    name: source.name,
    ...settings,
  })
}

function MakeupAsset() {
  const fbx = useFBX("/Makeup.fbx")
  const model = useMemo(() => {
    const clone = fbx.clone(true)
    clone.traverse((object) => {
      if (!(object instanceof Mesh)) return

      object.castShadow = true
      object.receiveShadow = true
      object.material = Array.isArray(object.material)
        ? object.material.map(createRenderMaterial)
        : createRenderMaterial(object.material)
    })
    return clone
  }, [fbx])

  return (
    <group scale={0.37} position={[0, -0.1, 0]}>
      <group position={[-0.18, -4.04, 0.2]}>
        <primitive object={model} />
      </group>
    </group>
  )
}

export default function MakeupModel3D() {
  return (
    <div className="relative h-full w-full overflow-hidden" role="img" aria-label="Interactive 3D makeup products display">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="absolute left-[22%] top-[18%] h-10 w-10 rounded-full bg-[#fff3ec]/90 blur-xl" />
        <span className="absolute right-[22%] top-[32%] h-7 w-7 rounded-full bg-[#eebdca]/65 blur-lg" />
        <span className="absolute right-[34%] bottom-[20%] h-14 w-14 rounded-full bg-[#f7ded4]/70 blur-2xl" />
      </div>
      <Canvas
        className="relative z-10"
        camera={{ position: [0, 0, 8.5], fov: 34 }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        shadows
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping
          gl.toneMappingExposure = 1.08
        }}
      >
        <ambientLight intensity={0.55} />
        <hemisphereLight args={["#fff8f5", "#75545a", 1.1]} />
        <directionalLight
          position={[4, 7, 5]}
          intensity={5}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <spotLight
          position={[0, 5, 5]}
          color="#fff8f4"
          intensity={40}
          angle={0.45}
          penumbra={0.9}
        />
        <pointLight position={[-4, 2, 3]} color="#ffe4dc" intensity={30} />
        <pointLight position={[3, 1, -3]} color="#fff4e8" intensity={22} />

        <Suspense fallback={null}>
          <Environment
            files="/environments/white_studio_06_1k.hdr"
            environmentIntensity={1.15}
          />
          <MakeupAsset />
          <ContactShadows
            position={[0, -1.65, 0]}
            opacity={0.28}
            scale={4.5}
            blur={2.2}
            far={2.5}
            color="#78535b"
          />
        </Suspense>

        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={false}
          minPolarAngle={1.18}
          maxPolarAngle={1.95}
        />
      </Canvas>
    </div>
  )
}
