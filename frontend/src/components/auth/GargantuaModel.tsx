import { LoaderIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface GargantuaModelProps {
  src?: string;
  className?: string;
}

export function GargantuaModel({ src = "/gargantua.glb", className = "" }: GargantuaModelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let animationFrameId = 0;
    let mixer: THREE.AnimationMixer | null = null;
    let modelRoot: THREE.Object3D | null = null;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 320;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(0, 0.6, 5.2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => {
        if (!disposed) setStatus("error");
      });
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.appendChild(renderer.domElement);

    // Subtle cosmic lighting so both emissive and standard materials look cinematic.
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const warmKeyLight = new THREE.PointLight(0xffcb96, 18, 40);
    warmKeyLight.position.set(4, 2, 5);
    scene.add(warmKeyLight);

    const coolRimLight = new THREE.DirectionalLight(0x6ea8ff, 1.4);
    coolRimLight.position.set(-5, -2, -4);
    scene.add(coolRimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.8;

    const loader = new GLTFLoader();
    loader.load(
      src,
      (gltf) => {
        if (disposed) return;

        const root = gltf.scene;
        modelRoot = root;

        // Auto-center and scale the GLB model so it fits cleanly regardless of export scale.
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetSize = 3.2;
        const scale = targetSize / maxDim;

        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

        // Give the accretion disk a subtle cinematic tilt.
        root.rotation.x = 0.14;

        scene.add(root);

        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(root);
          for (const clip of gltf.animations) {
            mixer.clipAction(clip).play();
          }
        }

        setStatus("ready");
      },
      undefined,
      (error) => {
        if (disposed) return;
        console.error("Failed to load Gargantua 3D model:", error);
        setStatus("error");
      },
    );

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(1, Math.floor(entry.contentRect.width));
      const nextHeight = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const animate = () => {
      if (disposed) return;
      animationFrameId = window.requestAnimationFrame(animate);

      const delta = clock.getDelta();
      if (mixer) mixer.update(delta);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      controls.dispose();

      if (modelRoot) {
        modelRoot.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry?.dispose();
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of materials) {
              mat?.dispose();
            }
          }
        });
      }

      if (mixer) {
        mixer.stopAllAction();
      }

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [src]);

  return (
    <div
      className={`relative h-[min(44vh,380px)] w-full max-w-[34rem] md:h-[min(52vh,440px)] ${className}`}
      aria-label="Interactive 3D Gargantua black hole model"
    >
      <div
        ref={containerRef}
        className={[
          "h-full w-full cursor-grab active:cursor-grabbing transition-opacity duration-700",
          status === "ready" ? "opacity-100" : "opacity-0",
        ].join(" ")}
      />

      {status === "loading" ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 text-xs text-zinc-300 backdrop-blur-md">
            <LoaderIcon className="size-3.5 animate-spin text-accent" aria-hidden />
            <span>Loading Gargantua...</span>
          </div>
        </div>
      ) : null}

      {status === "error" ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
          <p className="text-xs text-zinc-400">
            Could not load the 3D model. Make sure{" "}
            <code className="rounded bg-white/10 px-1 py-0.5 text-zinc-200">/gargantua.glb</code>{" "}
            is in <code className="rounded bg-white/10 px-1 py-0.5 text-zinc-200">public/</code>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
