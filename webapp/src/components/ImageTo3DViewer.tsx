import { useState, useRef, useEffect, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import Anthropic from "@anthropic-ai/sdk";
import type { AppSettings } from "../types";

interface SceneObject {
  type: "box" | "cylinder" | "cone" | "sphere" | "plane";
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  rotation?: [number, number, number];
  opacity?: number;
}

interface Scene3D {
  background: string;
  ambientLight: string;
  sunLight: { color: string; intensity: number; position: [number, number, number] };
  objects: SceneObject[];
}

interface ImageTo3DViewerProps {
  settings: AppSettings;
  onClose: () => void;
}

const SYSTEM_PROMPT = `You are a 3D scene generator. When given an image, analyze it and produce a JSON description of a 3D scene that represents the key elements of the image.

Return ONLY valid JSON (no markdown, no explanation) matching this schema:
{
  "background": "<hex sky color>",
  "ambientLight": "<hex color>",
  "sunLight": { "color": "<hex>", "intensity": <0-3>, "position": [x, y, z] },
  "objects": [
    {
      "type": "box" | "cylinder" | "cone" | "sphere" | "plane",
      "position": [x, y, z],
      "scale": [x, y, z],
      "color": "<hex>",
      "rotation": [rx, ry, rz],
      "opacity": <0-1>
    }
  ]
}

Guidelines:
- Use a coordinate system where Y is up, scene fits within ±20 units
- Ground is at y=0, place objects above it
- Create 15-40 objects to represent the scene's main elements
- Use accurate colors from the image
- For architectural structures, use stacked boxes to approximate their silhouette
- Include ground plane (large flat plane), sky elements, and main subjects
- For water: use a slightly transparent blue plane
- For trees: use green cylinders (trunk) with green spheres/cones on top
- For towers: use tall narrow boxes with detail boxes
- Include background elements at lower detail`;

export default function ImageTo3DViewer({ settings, onClose }: ImageTo3DViewerProps) {
  const [imageData, setImageData] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "analyzing" | "rendering" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [progress, setProgress] = useState("");

  const canvasRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animFrameRef = useRef<number>(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const cleanupThree = useCallback(() => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (controlsRef.current) controlsRef.current.dispose();
    if (rendererRef.current) {
      rendererRef.current.dispose();
      rendererRef.current.domElement.remove();
      rendererRef.current = null;
    }
    if (sceneRef.current) {
      sceneRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      sceneRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanupThree(), [cleanupThree]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      // Extract base64 data
      const base64 = result.split(",")[1];
      setImageData(base64);
      setImagePreview(result);
      setStatus("idle");
      setErrorMsg("");
    };
    reader.readAsDataURL(file);
  };

  const buildScene = useCallback((scene3d: Scene3D) => {
    if (!canvasRef.current) return;
    cleanupThree();

    const container = canvasRef.current;
    const w = container.clientWidth;
    const h = container.clientHeight;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(scene3d.background || "#87CEEB");
    scene.fog = new THREE.Fog(scene3d.background || "#87CEEB", 40, 100);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 200);
    camera.position.set(0, 12, 28);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 3, 0);
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 5;
    controls.maxDistance = 80;
    controlsRef.current = controls;

    // Lights
    const ambient = new THREE.AmbientLight(scene3d.ambientLight || "#ffffff", 0.5);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(
      scene3d.sunLight?.color || "#fffbe0",
      scene3d.sunLight?.intensity ?? 1.5
    );
    const sp = scene3d.sunLight?.position || [10, 20, 10];
    sun.position.set(sp[0], sp[1], sp[2]);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 100;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    scene.add(sun);

    // Build objects
    for (const obj of scene3d.objects) {
      let geometry: THREE.BufferGeometry;
      switch (obj.type) {
        case "cylinder":
          geometry = new THREE.CylinderGeometry(
            obj.scale[0] / 2, obj.scale[0] / 2, obj.scale[1], 12
          );
          break;
        case "cone":
          geometry = new THREE.ConeGeometry(obj.scale[0] / 2, obj.scale[1], 12);
          break;
        case "sphere":
          geometry = new THREE.SphereGeometry(obj.scale[0] / 2, 16, 12);
          break;
        case "plane":
          geometry = new THREE.PlaneGeometry(obj.scale[0], obj.scale[2] || obj.scale[1]);
          break;
        default:
          geometry = new THREE.BoxGeometry(obj.scale[0], obj.scale[1], obj.scale[2]);
      }

      const opacity = obj.opacity ?? 1;
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color),
        transparent: opacity < 1,
        opacity,
        roughness: 0.7,
        metalness: 0.05,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...obj.position);
      if (obj.rotation) mesh.rotation.set(...obj.rotation);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Animation loop
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize handler
    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", onResize);
  }, [cleanupThree]);

  const handleGenerate = async () => {
    if (!imageData) return;
    if (!settings.apiKey) {
      setErrorMsg("Please add your Anthropic API key in Settings.");
      setStatus("error");
      return;
    }

    setStatus("analyzing");
    setProgress("Analyzing image with Claude vision...");
    setErrorMsg("");

    const client = new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });

    try {
      const response = await client.messages.create({
        model: "claude-opus-4-6",
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: "image/jpeg", data: imageData },
              },
              {
                type: "text",
                text: "Analyze this image and generate a 3D scene JSON that captures its key visual elements, colors, and spatial layout. Be creative and detailed.",
              },
            ],
          },
        ],
      });

      setProgress("Building 3D scene...");
      setStatus("rendering");

      const textBlock = response.content.find((b) => b.type === "text");
      if (!textBlock || textBlock.type !== "text") throw new Error("No text response from Claude");

      let jsonStr = textBlock.text.trim();
      // Strip markdown fences if present
      jsonStr = jsonStr.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");

      const scene3d = JSON.parse(jsonStr) as Scene3D;

      // Small delay to let canvas mount
      setTimeout(() => {
        buildScene(scene3d);
        setStatus("done");
        setProgress("");
      }, 100);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      setStatus("error");
      setProgress("");
    }
  };

  const isAnalyzing = status === "analyzing" || status === "rendering";

  return (
    <div className="image3d-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="image3d-modal">
        <div className="image3d-header">
          <div className="image3d-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            </svg>
            Image to 3D Model
          </div>
          <button className="icon-btn" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="image3d-body">
          {/* Left panel */}
          <div className="image3d-left">
            <div
              className="image3d-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) {
                  const fakeEvent = { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;
                  handleFileChange(fakeEvent);
                }
              }}
            >
              {imagePreview ? (
                <img src={imagePreview} alt="Input" className="image3d-preview" />
              ) : (
                <div className="image3d-dropzone-placeholder">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.4">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <p>Click or drop an image here</p>
                  <span>JPG, PNG, GIF, WebP</span>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />

            <button
              className="image3d-generate-btn"
              onClick={handleGenerate}
              disabled={!imageData || isAnalyzing}
            >
              {isAnalyzing ? (
                <>
                  <span className="image3d-spinner" />
                  {status === "analyzing" ? "Analyzing..." : "Building scene..."}
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  Generate 3D Model
                </>
              )}
            </button>

            {status === "error" && (
              <div className="image3d-error">{errorMsg}</div>
            )}

            {status === "done" && (
              <div className="image3d-hint">
                Drag to orbit · Scroll to zoom · Right-drag to pan
              </div>
            )}
          </div>

          {/* Right panel: Three.js canvas */}
          <div className="image3d-right">
            {status === "idle" && !imagePreview && (
              <div className="image3d-canvas-placeholder">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.2">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
                <p>Upload an image and click "Generate 3D Model"</p>
              </div>
            )}
            {(status === "idle" && imagePreview) && (
              <div className="image3d-canvas-placeholder">
                <p>Click "Generate 3D Model" to convert your image</p>
              </div>
            )}
            {(status === "analyzing" || status === "rendering") && (
              <div className="image3d-canvas-placeholder">
                <div className="image3d-loading-dots">
                  <span /><span /><span />
                </div>
                <p>{progress}</p>
              </div>
            )}
            <div
              ref={canvasRef}
              className="image3d-canvas"
              style={{ display: status === "done" ? "block" : "none" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
