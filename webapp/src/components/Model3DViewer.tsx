import { useEffect, useRef } from "react";
import * as THREE from "three";

interface Model3DViewerProps {
  modelData: object;
}

export default function Model3DViewer({ modelData }: Model3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());

  useEffect(() => {
    if (!containerRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a1a);
    sceneRef.current = scene;

    // Camera setup
    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.z = 30;

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);

    // Load model from JSON
    loadModelFromJSON(scene, modelData);

    // Mouse controls
    let isDragging = false;
    let previousMousePosition = { x: 0, y: 0 };
    const rotation = { x: 0, y: 0 };
    let zoomLevel = 1;

    renderer.domElement.addEventListener("mousedown", (e: Event) => {
      const mouseEvent = e as MouseEvent;
      isDragging = true;
      previousMousePosition = { x: mouseEvent.clientX, y: mouseEvent.clientY };
    });

    renderer.domElement.addEventListener("mousemove", (e: Event) => {
      const mouseEvent = e as MouseEvent;
      if (isDragging) {
        const deltaX = mouseEvent.clientX - previousMousePosition.x;
        const deltaY = mouseEvent.clientY - previousMousePosition.y;

        rotation.y += deltaX * 0.01;
        rotation.x += deltaY * 0.01;

        scene.rotation.y = rotation.y;
        scene.rotation.x = rotation.x;

        previousMousePosition = { x: mouseEvent.clientX, y: mouseEvent.clientY };
      }
    });

    renderer.domElement.addEventListener("mouseup", () => {
      isDragging = false;
    });

    renderer.domElement.addEventListener("wheel", (e: Event) => {
      const wheelEvent = e as WheelEvent;
      wheelEvent.preventDefault();
      zoomLevel += (wheelEvent.deltaY > 0 ? 1 : -1) * 0.1;
      zoomLevel = Math.max(0.1, Math.min(5, zoomLevel));
      camera.position.z = 30 / zoomLevel;
    });

    // Animation loop
    const animate = () => {
      requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    // Handle resize
    const handleResize = () => {
      const newWidth = containerRef.current?.clientWidth || width;
      const newHeight = containerRef.current?.clientHeight || height;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };

    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("mousedown", () => {});
      renderer.domElement.removeEventListener("mousemove", () => {});
      renderer.domElement.removeEventListener("mouseup", () => {});
      renderer.domElement.removeEventListener("wheel", () => {});
      containerRef.current?.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, [modelData]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
        borderRadius: "4px",
      }}
    >
      <div
        style={{
          position: "absolute",
          bottom: "1rem",
          left: "1rem",
          background: "rgba(0,0,0,0.6)",
          color: "white",
          padding: "0.5rem 1rem",
          borderRadius: "4px",
          fontSize: "0.85rem",
          pointerEvents: "none",
        }}
      >
        <p style={{ margin: "0.25rem 0" }}>Drag to rotate • Scroll to zoom</p>
      </div>
    </div>
  );
}

function loadModelFromJSON(scene: THREE.Scene, data: any) {
  try {
    const geometries: { [key: string]: THREE.BufferGeometry } = {};
    const materials: { [key: string]: THREE.Material } = {};

    // Load geometries
    if (data.geometries) {
      data.geometries.forEach((geom: any) => {
        let geometry: THREE.BufferGeometry;

        switch (geom.type) {
          case "BoxGeometry":
            geometry = new THREE.BoxGeometry(
              geom.width || 1,
              geom.height || 1,
              geom.depth || 1
            );
            break;
          case "SphereGeometry":
            geometry = new THREE.SphereGeometry(
              geom.radius || 1,
              geom.widthSegments || 32,
              geom.heightSegments || 32
            );
            break;
          case "ConeGeometry":
            geometry = new THREE.ConeGeometry(
              geom.radius || 1,
              geom.height || 1,
              geom.radialSegments || 32
            );
            break;
          case "CylinderGeometry":
            geometry = new THREE.CylinderGeometry(
              geom.radiusTop || 1,
              geom.radiusBottom || 1,
              geom.height || 1,
              geom.radialSegments || 32
            );
            break;
          case "PlaneGeometry":
            geometry = new THREE.PlaneGeometry(
              geom.width || 1,
              geom.height || 1
            );
            break;
          default:
            geometry = new THREE.BoxGeometry(1, 1, 1);
        }

        geometries[geom.uuid] = geometry;
      });
    }

    // Load materials
    if (data.materials) {
      data.materials.forEach((mat: any) => {
        let material: THREE.Material;

        switch (mat.type) {
          case "MeshPhongMaterial":
            material = new THREE.MeshPhongMaterial({
              color: mat.color || 0x888888,
              specular: mat.specular || 0x111111,
              shininess: mat.shininess || 30,
              emissive: mat.emissive || 0x000000,
            });
            break;
          case "MeshStandardMaterial":
            material = new THREE.MeshStandardMaterial({
              color: mat.color || 0x888888,
              metalness: mat.metalness || 0,
              roughness: mat.roughness || 0.5,
            });
            break;
          case "MeshLambertMaterial":
            material = new THREE.MeshLambertMaterial({
              color: mat.color || 0x888888,
              emissive: mat.emissive || 0x000000,
            });
            break;
          default:
            material = new THREE.MeshPhongMaterial({ color: 0x888888 });
        }

        materials[mat.uuid] = material;
      });
    }

    // Load objects
    if (data.object) {
      loadObject(scene, data.object, geometries, materials);
    }
  } catch (error) {
    console.error("Error loading model:", error);
    // Add a default cube if model loading fails
    const geometry = new THREE.BoxGeometry(10, 10, 10);
    const material = new THREE.MeshPhongMaterial({ color: 0x0088ff });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
  }
}

function loadObject(
  parent: THREE.Object3D,
  objData: any,
  geometries: { [key: string]: THREE.BufferGeometry },
  materials: { [key: string]: THREE.Material }
) {
  let object: THREE.Object3D;

  if (objData.type === "Mesh" && objData.geometry && objData.material) {
    const geometry = geometries[objData.geometry];
    const material = materials[objData.material];

    if (geometry && material) {
      object = new THREE.Mesh(geometry, material);
    } else {
      object = new THREE.Group();
    }
  } else {
    object = new THREE.Group();
  }

  // Set position, rotation, scale
  if (objData.position && Array.isArray(objData.position)) {
    const pos = objData.position as [number, number, number];
    object.position.set(pos[0], pos[1], pos[2]);
  }
  if (objData.rotation && Array.isArray(objData.rotation)) {
    const rot = objData.rotation as [number, number, number];
    object.rotation.set(rot[0], rot[1], rot[2]);
  }
  if (objData.scale && Array.isArray(objData.scale)) {
    const scale = objData.scale as [number, number, number];
    object.scale.set(scale[0], scale[1], scale[2]);
  }

  parent.add(object);

  // Load children
  if (objData.children && Array.isArray(objData.children)) {
    objData.children.forEach((childData: any) => {
      loadObject(object, childData, geometries, materials);
    });
  }
}
